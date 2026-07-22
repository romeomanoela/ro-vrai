import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { NODE_R, arcShape, distance, fitViewBox } from '../lib/geometry'
import type { FlowMap, Network, NodeId, Step } from '../lib/types'

export type Selection = { kind: 'node'; id: NodeId } | { kind: 'arc'; id: string } | null

interface Props {
  net: Network
  flow: FlowMap
  step: Step | null
  selection?: Selection
  locked: boolean
  /** taille imposée : le canvas ne se mesure plus, utilisé pour le rapport imprimé */
  fixedSize?: { w: number; h: number }
  onSelect?: (sel: Selection) => void
  onMoveNode?: (id: NodeId, x: number, y: number) => void
  onCreateNode?: (x: number, y: number) => void
  onCreateArc?: (from: NodeId, to: NodeId) => void
}

type Drag =
  | { kind: 'move'; id: NodeId; dx: number; dy: number; moved: boolean }
  | { kind: 'link'; from: NodeId; x: number; y: number }
  | null

export function GraphCanvas(props: Props) {
  const { net, flow, step, selection, locked, fixedSize } = props
  const svgRef = useRef<SVGSVGElement>(null)
  const viewBoxRef = useRef('0 0 900 560')
  const [measured, setMeasured] = useState({ w: 900, h: 560 })
  const size = fixedSize ?? measured
  const [drag, setDrag] = useState<Drag>(null)
  const [hover, setHover] = useState<NodeId | null>(null)

  useLayoutEffect(() => {
    const el = svgRef.current
    if (!el || fixedSize) return
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect
      if (r.width > 0 && r.height > 0) setMeasured({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixedSize])

  useEffect(() => {
    if (locked) setDrag(null)
  }, [locked])

  const nodeById = new Map(net.nodes.map((n) => [n.id, n]))
  const hasReverse = new Set(
    net.arcs.filter((a) => net.arcs.some((b) => b.from === a.to && b.to === a.from)).map((a) => a.id),
  )

  const chainDir = new Map<string, 1 | -1>()
  const chainNodes = new Set<NodeId>()
  if (step?.chain) {
    for (const link of step.chain) {
      chainDir.set(link.arcId, link.dir)
      chainNodes.add(link.prev)
      chainNodes.add(link.node)
    }
  }
  const cutArcs = new Set(step?.cut?.arcs ?? [])
  const blockedArcs = new Set(step?.blocked ?? [])
  const cutSide = new Set(step?.cut?.S ?? [])
  const marks = step?.marks ?? null
  const showCut = step?.phase === 'done'

  /** coordonnées écran → coordonnées du graphe (le cadre de vue est mobile) */
  function point(e: { clientX: number; clientY: number }) {
    const svg = svgRef.current!
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }

  function nodeAt(p: { x: number; y: number }) {
    return net.nodes.find((n) => distance(n, p) <= NODE_R + 6) ?? null
  }

  function onPointerDownNode(e: PointerEvent, id: NodeId, linking: boolean) {
    e.stopPropagation()
    props.onSelect?.({ kind: 'node', id })
    if (locked) return
    const p = point(e)
    const node = nodeById.get(id)!
    // la capture échoue si le pointeur n'est plus actif : ce n'est pas une
    // raison d'abandonner le glisser
    try {
      svgRef.current!.setPointerCapture(e.pointerId)
    } catch {
      /* pas de capture, le glisser reste géré par les écouteurs du SVG */
    }
    setDrag(
      linking
        ? { kind: 'link', from: id, x: p.x, y: p.y }
        : { kind: 'move', id, dx: node.x - p.x, dy: node.y - p.y, moved: false },
    )
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag) return
    const p = point(e)
    if (drag.kind === 'move') {
      props.onMoveNode?.(drag.id, p.x + drag.dx, p.y + drag.dy)
      if (!drag.moved) setDrag({ ...drag, moved: true })
    } else {
      setDrag({ ...drag, x: p.x, y: p.y })
      setHover(nodeAt(p)?.id ?? null)
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (drag?.kind === 'link') {
      const target = nodeAt(point(e))
      if (target && target.id !== drag.from) props.onCreateArc?.(drag.from, target.id)
    }
    setDrag(null)
    setHover(null)
  }

  const linkSource = drag?.kind === 'link' ? nodeById.get(drag.from) : null

  // Le cadre est figé pendant un déplacement, sinon le graphe glisserait sous
  // le curseur à chaque recalcul de la boîte englobante.
  if (drag?.kind !== 'move') viewBoxRef.current = fitViewBox(net.nodes, size.w, size.h)

  const arcViews = net.arcs.flatMap((arc) => {
    const a = nodeById.get(arc.from)
    const b = nodeById.get(arc.to)
    if (!a || !b) return []
    const f = flow[arc.id] ?? 0
    const dir = chainDir.get(arc.id)
    const classes = ['arc']
    if (f > 0 && f < arc.capacity) classes.push('arc--used')
    if (f >= arc.capacity) classes.push('arc--sat')
    if (blockedArcs.has(arc.id)) classes.push('arc--blocked')
    if (showCut && cutArcs.has(arc.id)) classes.push('arc--cut')
    if (dir === 1) classes.push('arc--fwd')
    if (dir === -1) classes.push('arc--back')
    if (selection?.kind === 'arc' && selection.id === arc.id) classes.push('arc--sel')
    return [{ arc, f, dir, shape: arcShape(a, b, hasReverse.has(arc.id) ? 24 : 0), cls: classes.join(' ') }]
  })

  const select = (id: string) => (e: PointerEvent) => {
    e.stopPropagation()
    props.onSelect?.({ kind: 'arc', id })
  }

  return (
    <svg
      ref={svgRef}
      class={`canvas${locked ? ' canvas--locked' : ''}${fixedSize ? ' canvas--static' : ''}`}
      viewBox={viewBoxRef.current}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerDown={() => props.onSelect?.(null)}
      onDblClick={(e) => {
        if (locked) return
        const p = point(e)
        props.onCreateNode?.(p.x, p.y)
      }}
    >
      {/* Les traits d'abord, les étiquettes ensuite : sinon un arc tracé plus
          tard passerait par-dessus l'étiquette d'un arc tracé plus tôt. */}
      <g class="arcs">
        {arcViews.map(({ arc, shape, cls }) => (
          <g key={arc.id} class={cls} onPointerDown={select(arc.id)}>
            <path class="arc__hit" d={shape.d} />
            <path class="arc__line" d={shape.d} />
            <polygon class="arc__head" points={shape.head} />
          </g>
        ))}
      </g>

      <g class="arc-labels">
        {arcViews.map(({ arc, f, dir, shape, cls }) => (
          <g key={arc.id} class={cls} onPointerDown={select(arc.id)}>
            <g class="arc__label" transform={`translate(${shape.labelX} ${shape.labelY})`}>
              <rect x={-21} y={-11} width={42} height={22} rx={6} />
              <text text-anchor="middle" dy="0.34em">
                <tspan class="arc__flow">{f}</tspan>
                <tspan class="arc__slash"> / </tspan>
                <tspan class="arc__cap">{arc.capacity}</tspan>
              </text>
            </g>
            {dir === -1 && (
              <text class="arc__sign" x={shape.labelX} y={shape.labelY - 18} text-anchor="middle">
                −
              </text>
            )}
          </g>
        ))}
      </g>

      {linkSource && drag?.kind === 'link' && (
        <line class="link-preview" x1={linkSource.x} y1={linkSource.y} x2={drag.x} y2={drag.y} />
      )}

      <g class="nodes">
        {net.nodes.map((n) => {
          const isSource = n.id === net.source
          const isSink = n.id === net.sink
          const mark = marks?.[n.id]
          const classes = ['node']
          if (isSource) classes.push('node--source')
          if (isSink) classes.push('node--sink')
          if (chainNodes.has(n.id)) classes.push('node--chain')
          if (showCut && cutSide.has(n.id)) classes.push('node--cutS')
          if (selection?.kind === 'node' && selection.id === n.id) classes.push('node--sel')
          if (hover === n.id && drag?.kind === 'link' && drag.from !== n.id) classes.push('node--target')

          return (
            <g key={n.id} class={classes.join(' ')} transform={`translate(${n.x} ${n.y})`}>
              {!locked && (
                <circle
                  class="node__ring"
                  r={NODE_R + 7}
                  onPointerDown={(e) => onPointerDownNode(e, n.id, true)}
                />
              )}
              <circle
                class="node__disc"
                r={NODE_R}
                onPointerDown={(e) => onPointerDownNode(e, n.id, false)}
              />
              <text class="node__label" text-anchor="middle" dy="0.34em">
                {n.label}
              </text>
              {(isSource || isSink) && (
                <text class="node__role" text-anchor="middle" y={NODE_R + 17}>
                  {isSource ? 'source' : 'destination'}
                </text>
              )}
              {mark && (
                <g class={`node__mark node__mark--${mark.sign === '+' ? 'plus' : 'minus'}`}>
                  <rect x={-20} y={-NODE_R - 24} width={40} height={19} rx={9} />
                  <text text-anchor="middle" y={-NODE_R - 10}>
                    {mark.from === null
                      ? '+'
                      : `${mark.sign === '+' ? '+' : '−'}${nodeById.get(mark.from)?.label ?? ''}`}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </g>

      {!net.nodes.length && (
        <text class="canvas__hint" x={size.w / 2} y={size.h / 2} text-anchor="middle">
          Double-cliquez pour créer un sommet
        </text>
      )}
    </svg>
  )
}
