export type NodeId = string

export interface FlowNode {
  id: NodeId
  label: string
  x: number
  y: number
}

export interface FlowArc {
  id: string
  from: NodeId
  to: NodeId
  capacity: number
}

export interface Network {
  nodes: FlowNode[]
  arcs: FlowArc[]
  source: NodeId | null
  sink: NodeId | null
}

/** flot porté par chaque arc, indexé par `arc.id` */
export type FlowMap = Record<string, number>

/**
 * Un maillon d'une chaîne : on passe de `prev` à `node` en empruntant l'arc
 * `arcId`. `dir = 1` on suit l'arc dans son sens (on ajoute du flot),
 * `dir = -1` on le remonte à contre-sens (on annule du flot).
 */
export interface ChainLink {
  arcId: string
  dir: 1 | -1
  prev: NodeId
  node: NodeId
}

/** marque de la procédure de Ford-Fulkerson : `+i` ou `−i` */
export interface Mark {
  sign: '+' | '-'
  from: NodeId | null
  viaArc: string | null
}

export interface Cut {
  S: NodeId[]
  T: NodeId[]
  arcs: string[]
  capacity: number
}

export type Phase = 'init' | 'bloch' | 'ford' | 'done'

export interface Step {
  id: number
  phase: Phase
  /** numéro d'itération à l'intérieur de la phase, 0 pour les étapes de bilan */
  iteration: number
  title: string
  lines: string[]
  /** flot à l'issue de l'étape */
  flow: FlowMap
  chain: ChainLink[] | null
  delta: number | null
  marks: Record<NodeId, Mark> | null
  value: number
  cut: Cut | null
  /** arcs bloqués par Bloch à l'issue de cette étape */
  blocked: string[]
  /** arc bloqué par cette étape précise, quand elle a mis un circuit en évidence */
  blocage: string | null
}
