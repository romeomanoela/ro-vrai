export const NODE_R = 25

export interface Point {
  x: number
  y: number
}

export interface ArcShape {
  /** tracé de l'arc, s'arrête à la base de la flèche */
  d: string
  /** triangle de la pointe */
  head: string
  /** ancrage de l'étiquette de capacité */
  labelX: number
  labelY: number
}

function norm(p: Point): Point {
  const len = Math.hypot(p.x, p.y) || 1
  return { x: p.x / len, y: p.y / len }
}

/** point situé à la distance `r` de `from`, en direction de `toward` */
function offset(from: Point, toward: Point, r: number): Point {
  const u = norm({ x: toward.x - from.x, y: toward.y - from.y })
  return { x: from.x + u.x * r, y: from.y + u.y * r }
}

/**
 * Fraction de la courbe où l'on ancre l'étiquette. Volontairement décalée du
 * milieu : deux arcs qui se croisent se croisent presque toujours en leur
 * milieu, donc y poser les étiquettes les ferait se télescoper.
 */
const LABEL_T = 0.33

/**
 * Arc de `a` vers `b`. `bend` est la flèche de la courbe en pixels : 0 pour un
 * segment droit, non nul quand l'arc opposé existe pour qu'ils ne se recouvrent
 * pas.
 */
export function arcShape(a: Point, b: Point, bend: number): ArcShape {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const d = { x: b.x - a.x, y: b.y - a.y }
  const len = Math.hypot(d.x, d.y) || 1
  const n = { x: -d.y / len, y: d.x / len }
  // le sommet d'une quadratique est à mi-chemin du point de contrôle
  const ctrl = { x: mid.x + n.x * bend * 2, y: mid.y + n.y * bend * 2 }

  const start = offset(a, ctrl, NODE_R)
  const tip = offset(b, ctrl, NODE_R + 1)

  const dir = norm({ x: tip.x - ctrl.x, y: tip.y - ctrl.y })
  const perp = { x: -dir.y, y: dir.x }
  const HEAD = 11
  const WING = 5
  const base = { x: tip.x - dir.x * HEAD, y: tip.y - dir.y * HEAD }
  const head = [
    `${tip.x},${tip.y}`,
    `${base.x + perp.x * WING},${base.y + perp.y * WING}`,
    `${base.x - perp.x * WING},${base.y - perp.y * WING}`,
  ].join(' ')

  // B(t) et B'(t) de la quadratique start → ctrl → base
  const t = LABEL_T
  const u = 1 - t
  const at = {
    x: u * u * start.x + 2 * u * t * ctrl.x + t * t * base.x,
    y: u * u * start.y + 2 * u * t * ctrl.y + t * t * base.y,
  }
  const tangent = norm({
    x: 2 * u * (ctrl.x - start.x) + 2 * t * (base.x - ctrl.x),
    y: 2 * u * (ctrl.y - start.y) + 2 * t * (base.y - ctrl.y),
  })

  return {
    d: `M ${start.x} ${start.y} Q ${ctrl.x} ${ctrl.y} ${base.x} ${base.y}`,
    head,
    labelX: at.x - tangent.y * 14,
    labelY: at.y + tangent.x * 14,
  }
}

/**
 * Cadre de vue centré sur le graphe. On n'agrandit jamais au-delà de 1× (la
 * boîte fait au moins la taille du conteneur) et on l'étire au format du
 * conteneur pour éviter les bandes noires de `preserveAspectRatio`.
 */
export function fitViewBox(nodes: Point[], w: number, h: number): string {
  if (!nodes.length || w <= 0 || h <= 0) return `0 0 ${Math.max(w, 1)} ${Math.max(h, 1)}`
  const pad = NODE_R + 55
  const minX = Math.min(...nodes.map((n) => n.x)) - pad
  const maxX = Math.max(...nodes.map((n) => n.x)) + pad
  const minY = Math.min(...nodes.map((n) => n.y)) - pad
  const maxY = Math.max(...nodes.map((n) => n.y)) + pad

  // On accepte d'agrandir un petit graphe, mais pas au point de le caricaturer.
  const ZOOM_MAX = 1.5
  let vw = Math.max(maxX - minX, w / ZOOM_MAX)
  let vh = Math.max(maxY - minY, h / ZOOM_MAX)
  const ratio = w / h
  if (vw / vh > ratio) vh = vw / ratio
  else vw = vh * ratio

  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
