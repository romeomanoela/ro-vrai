import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import { GraphCanvas, type Selection } from './components/GraphCanvas'
import { Inspector } from './components/Inspector'
import { PrintReport } from './components/PrintReport'
import { StepPanel } from './components/StepPanel'
import { cloneNetwork, defaultNetwork, examples } from './lib/examples'
import { type BlochSearch, type FordSearch, solve, validate, zeroFlow } from './lib/solver'
import type { FlowArc, FlowNode, Network, NodeId } from './lib/types'

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
let counter = 0
const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`

function nextLabel(net: Network): string {
  const used = new Set(net.nodes.map((n) => n.label))
  if (!net.source) return 's'
  if (!net.sink) return 't'
  for (const c of LETTERS) if (!used.has(c)) return c
  return `S${net.nodes.length}`
}

export function App() {
  const [net, setNet] = useState<Network>(defaultNetwork)
  const [netName, setNetName] = useState(examples[0].name)
  const [dirty, setDirty] = useState(false)
  const [search, setSearch] = useState<BlochSearch>('bloch')
  const [fordSearch, setFordSearch] = useState<FordSearch>('cours')
  const [selection, setSelection] = useState<Selection>(null)
  const [solved, setSolved] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  /** étape la plus avancée atteinte : la frise ne dévoile rien au-delà */
  const [maxSeen, setMaxSeen] = useState(0)

  const errors = useMemo(() => validate(net), [net])
  const solution = useMemo(
    () => (solved && errors.length === 0 ? solve(net, search, fordSearch) : null),
    [solved, net, search, fordSearch, errors.length],
  )
  const steps = solution?.steps ?? []
  const step = steps.length ? steps[Math.min(cursor, steps.length - 1)] : null
  const flow = step?.flow ?? zeroFlow(net)

  /** toute modification du réseau invalide la résolution en cours */
  const edit = useCallback((fn: (n: Network) => Network) => {
    setSolved(false)
    setPlaying(false)
    setCursor(0)
    setDirty(true)
    setNet((prev) => fn(cloneNetwork(prev)))
  }, [])

  /** charge un réseau tel quel : il porte alors son nom, sans mention « modifié » */
  const load = useCallback(
    (n: Network, name: string) => {
      setSelection(null)
      edit(() => n)
      setNetName(name)
      setDirty(false)
    },
    [edit],
  )

  const startSolve = useCallback(() => {
    if (errors.length) return
    setSolved(true)
    setCursor(0)
    setMaxSeen(0)
    setSelection(null)
    setPlaying(true)
  }, [errors.length])

  function deleteNode(id: NodeId) {
    edit((n) => {
      n.nodes = n.nodes.filter((x) => x.id !== id)
      n.arcs = n.arcs.filter((a) => a.from !== id && a.to !== id)
      if (n.source === id) n.source = null
      if (n.sink === id) n.sink = null
      return n
    })
    setSelection(null)
  }

  function deleteArc(id: string) {
    edit((n) => {
      n.arcs = n.arcs.filter((a) => a.id !== id)
      return n
    })
    setSelection(null)
  }

  useEffect(() => {
    setMaxSeen((m) => Math.max(m, cursor))
  }, [cursor])

  // lecture automatique
  useEffect(() => {
    if (!playing || !solution) return
    if (cursor >= solution.steps.length - 1) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setCursor((c) => c + 1), 1600)
    return () => window.clearTimeout(id)
  }, [playing, cursor, solution])

  // raccourcis clavier
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowRight') {
        setPlaying(false)
        setCursor((c) => Math.min(c + 1, steps.length - 1))
      } else if (e.key === 'ArrowLeft') {
        setPlaying(false)
        setCursor((c) => Math.max(c - 1, 0))
      } else if (e.key === ' ' && solved) {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection && !solved) {
        e.preventDefault()
        if (selection.kind === 'node') deleteNode(selection.id)
        else deleteArc(selection.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function createNode(x: number, y: number) {
    edit((n) => {
      const node: FlowNode = { id: uid('n'), label: nextLabel(n), x, y }
      n.nodes.push(node)
      if (!n.source) n.source = node.id
      else if (!n.sink) n.sink = node.id
      return n
    })
  }

  function createArc(from: NodeId, to: NodeId) {
    edit((n) => {
      if (n.arcs.some((a) => a.from === from && a.to === to)) return n
      const arc: FlowArc = { id: uid('e'), from, to, capacity: 1 }
      n.arcs.push(arc)
      return n
    })
    setSelection(null)
  }

  /** déplacer un sommet ne change pas le problème : la résolution est conservée */
  function moveNode(id: NodeId, x: number, y: number) {
    setNet((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
    }))
  }

  function setRole(id: NodeId, role: 'source' | 'sink') {
    edit((n) => {
      if (role === 'source') {
        n.source = n.source === id ? null : id
        if (n.sink === id) n.sink = null
      } else {
        n.sink = n.sink === id ? null : id
        if (n.source === id) n.source = null
      }
      return n
    })
  }

  return (
    <>
      <div class="app">
        <header class="topbar">
        <div class="brand">
          <span class="brand__mark">⇉</span>
          <div>
            <h1>Flot maximal</h1>
            <p>Flot complet par Manuel Bloch, puis flot maximal par Ford-Fulkerson</p>
          </div>
        </div>

        <div class="topbar__right">
          <label class="field field--inline">
            <span>Exemple</span>
            <select
              onChange={(e) => {
                const key = (e.target as HTMLSelectElement).value
                const ex = examples.find((x) => x.key === key)
                if (ex) load(cloneNetwork(ex.network), ex.name)
              }}
            >
              {examples.map((ex) => (
                <option key={ex.key} value={ex.key}>
                  {ex.name}
                </option>
              ))}
            </select>
          </label>
          <button
            class="chip"
            onClick={() => load({ nodes: [], arcs: [], source: null, sink: null }, 'Réseau personnalisé')}
          >
            Vider
          </button>
          <button class="btn btn--primary" disabled={errors.length > 0} onClick={startSolve}>
            Résoudre
          </button>
        </div>
      </header>

      <main class="workspace">
        <div class="stage">
          <GraphCanvas
            net={net}
            flow={flow}
            step={step}
            selection={selection}
            locked={solved}
            onSelect={setSelection}
            onMoveNode={moveNode}
            onCreateNode={createNode}
            onCreateArc={createArc}
          />
          <div class="legend">
            <span>
              <i class="sw sw--sat" /> arc saturé
            </span>
            <span>
              <i class="sw sw--fwd" /> chaîne, sens direct (+δ)
            </span>
            <span>
              <i class="sw sw--back" /> chaîne, contre-sens (−δ)
            </span>
            <span>
              <i class="sw sw--cut" /> coupe minimale
            </span>
          </div>
        </div>

        <aside class="side">
          {solution && step ? (
            <StepPanel
              net={net}
              step={step}
              steps={steps}
              completeFlowValue={solution.completeFlowValue}
              maxFlow={solution.maxFlow}
              seen={maxSeen}
              onEdit={() => {
                setSolved(false)
                setPlaying(false)
                setCursor(0)
              }}
              onExport={() => {
                setPlaying(false)
                // Chrome propose le titre du document comme nom de fichier
                const previous = document.title
                document.title = `Flot maximal — ${netName}`
                window.print()
                document.title = previous
              }}
            />
          ) : (
            <Inspector
              net={net}
              selection={selection}
              errors={errors}
              search={search}
              onSearch={(s) => {
                setSearch(s)
                setSolved(false)
              }}
              fordSearch={fordSearch}
              onFordSearch={(s) => {
                setFordSearch(s)
                setSolved(false)
              }}
              onSelect={setSelection}
              onRenameNode={(id, label) =>
                edit((n) => {
                  n.nodes = n.nodes.map((x) => (x.id === id ? { ...x, label } : x))
                  return n
                })
              }
              onSetRole={setRole}
              onDeleteNode={deleteNode}
              onSetCapacity={(id, capacity) =>
                edit((n) => {
                  // capacités entières : chaque amélioration ajoute alors au moins 1
                  // au flot, ce qui garantit la terminaison de la phase 2
                  const c = Math.round(capacity)
                  n.arcs = n.arcs.map((a) => (a.id === id ? { ...a, capacity: c } : a))
                  return n
                })
              }
              onDeleteArc={deleteArc}
            />
          )}
        </aside>
      </main>

      {solution && step && (
        <footer class="player">
          <div class="player__controls">
            <button
              class="icon-btn"
              title="Début"
              onClick={() => {
                setPlaying(false)
                setCursor(0)
              }}
            >
              ⏮
            </button>
            <button
              class="icon-btn"
              title="Étape précédente"
              onClick={() => {
                setPlaying(false)
                setCursor((c) => Math.max(0, c - 1))
              }}
            >
              ‹
            </button>
            <button
              class="icon-btn icon-btn--play"
              title="Lecture / pause"
              onClick={() => {
                if (cursor >= steps.length - 1) setCursor(0)
                setPlaying((p) => !p)
              }}
            >
              {playing ? '❙❙' : '▶'}
            </button>
            <button
              class="icon-btn"
              title="Étape suivante"
              onClick={() => {
                setPlaying(false)
                setCursor((c) => Math.min(steps.length - 1, c + 1))
              }}
            >
              ›
            </button>
            <button
              class="icon-btn"
              title="Fin"
              onClick={() => {
                setPlaying(false)
                setCursor(steps.length - 1)
              }}
            >
              ⏭
            </button>
          </div>

          <ol class="timeline">
            {steps.slice(0, maxSeen + 1).map((s, i) => (
              <li key={s.id}>
                <button
                  class={`tick tick--${s.phase}${i === cursor ? ' is-current' : ''}${i < cursor ? ' is-done' : ''}`}
                  title={s.title}
                  onClick={() => {
                    setPlaying(false)
                    setCursor(i)
                  }}
                >
                  <span>{s.phase === 'init' ? '0' : s.iteration || '✓'}</span>
                </button>
              </li>
            ))}
            {maxSeen < steps.length - 1 && (
              <li>
                <button
                  class="tick tick--more"
                  title="Étapes non encore atteintes — cliquer pour tout dévoiler"
                  onClick={() => {
                    setPlaying(false)
                    setMaxSeen(steps.length - 1)
                  }}
                >
                  <span>…</span>
                </button>
              </li>
            )}
          </ol>

          <div class="player__value">
            <span class="player__label">Valeur du flot</span>
            <strong>{step.value}</strong>
            {maxSeen >= steps.length - 1 && (
              <span class="player__of">/ {solution.maxFlow}</span>
            )}
          </div>
        </footer>
      )}
      </div>

      {solution && (
        <PrintReport
          net={net}
          netName={dirty ? `${netName} (modifié)` : netName}
          solution={solution}
          search={search}
          fordSearch={fordSearch}
        />
      )}
    </>
  )
}
