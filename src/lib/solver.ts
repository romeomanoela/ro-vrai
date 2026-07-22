import type {
  ChainLink,
  Cut,
  FlowArc,
  FlowMap,
  Mark,
  Network,
  NodeId,
  Step,
} from './types'

export type BlochSearch = 'bloch' | 'dfs' | 'bfs'

interface Adjacency {
  out: Map<NodeId, FlowArc[]>
  in: Map<NodeId, FlowArc[]>
}

function adjacency(net: Network): Adjacency {
  const out = new Map<NodeId, FlowArc[]>()
  const inc = new Map<NodeId, FlowArc[]>()
  for (const n of net.nodes) {
    out.set(n.id, [])
    inc.set(n.id, [])
  }
  for (const a of net.arcs) {
    out.get(a.from)?.push(a)
    inc.get(a.to)?.push(a)
  }
  return { out, in: inc }
}

export function zeroFlow(net: Network): FlowMap {
  const f: FlowMap = {}
  for (const a of net.arcs) f[a.id] = 0
  return f
}

/** valeur du flot = ce qui sort de la source moins ce qui y rentre */
export function flowValue(net: Network, flow: FlowMap): number {
  if (!net.source) return 0
  let v = 0
  for (const a of net.arcs) {
    if (a.from === net.source) v += flow[a.id] ?? 0
    if (a.to === net.source) v -= flow[a.id] ?? 0
  }
  return v
}

export function isSaturated(arc: FlowArc, flow: FlowMap): boolean {
  return (flow[arc.id] ?? 0) >= arc.capacity
}

/** goulot d'étranglement de la chaîne */
function bottleneck(chain: ChainLink[], arcs: Map<string, FlowArc>, flow: FlowMap): number {
  let d = Infinity
  for (const link of chain) {
    const arc = arcs.get(link.arcId)!
    const room = link.dir === 1 ? arc.capacity - (flow[arc.id] ?? 0) : (flow[arc.id] ?? 0)
    if (room < d) d = room
  }
  return d === Infinity ? 0 : d
}

function applyChain(chain: ChainLink[], flow: FlowMap, delta: number): FlowMap {
  const next = { ...flow }
  for (const link of chain) {
    next[link.arcId] = (next[link.arcId] ?? 0) + link.dir * delta
  }
  return next
}

function rebuild(prev: Map<NodeId, ChainLink>, sink: NodeId): ChainLink[] {
  const chain: ChainLink[] = []
  let cur = sink
  while (prev.has(cur)) {
    const link = prev.get(cur)!
    chain.unshift(link)
    cur = link.prev
  }
  return chain
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 1 — MANUEL BLOCH : recherche d'un flot complet
//
// On ne progresse qu'en marche avant, sur des arcs non saturés. Aucun flot déjà
// placé n'est remis en cause. Le flot obtenu est *complet* : tout chemin de s
// vers t comporte au moins un arc saturé.
//
// Procédure du cours, avec ρ(I,J) = C(I,J) − φ(I,J) la capacité résiduelle :
//   Initialisation : φ(I,J) = 0, donc ρ(I,J) = C(I,J).
//   Étape courante :
//     • choisir, parmi les arcs praticables, celui dont la capacité résiduelle
//       strictement positive ρ(I₀,J₀) est la plus faible ;
//     • déterminer un chemin simple passant par (I₀,J₀) :
//         – s'il est élémentaire, faire passer ρ(I₀,J₀) sur tous ses arcs,
//           ρ(I,J) ← ρ(I,J) − ρ(I₀,J₀) ;
//         – sinon, bloquer l'arc de plus faible capacité du circuit mis en
//           évidence.
// ─────────────────────────────────────────────────────────────────────────────

/** capacité résiduelle ρ(I,J) */
const residuelle = (a: FlowArc, flow: FlowMap) => a.capacity - (flow[a.id] ?? 0)

/** un arc est praticable s'il n'est pas bloqué et qu'il lui reste de la capacité */
const estPraticable = (a: FlowArc, flow: FlowMap, blocked: Set<string>) =>
  !blocked.has(a.id) && residuelle(a, flow) > 0

/** sommets atteignables depuis `from` en n'empruntant que des arcs praticables */
function atteignables(net: Network, flow: FlowMap, blocked: Set<string>, from: NodeId): Set<NodeId> {
  const vus = new Set<NodeId>([from])
  const file = [from]
  while (file.length) {
    const u = file.shift()!
    for (const a of net.arcs)
      if (a.from === u && !vus.has(a.to) && estPraticable(a, flow, blocked)) {
        vus.add(a.to)
        file.push(a.to)
      }
  }
  return vus
}

/** sommets depuis lesquels on peut atteindre `to` */
function coatteignables(net: Network, flow: FlowMap, blocked: Set<string>, to: NodeId): Set<NodeId> {
  const vus = new Set<NodeId>([to])
  const file = [to]
  while (file.length) {
    const u = file.shift()!
    for (const a of net.arcs)
      if (a.to === u && !vus.has(a.from) && estPraticable(a, flow, blocked)) {
        vus.add(a.from)
        file.push(a.from)
      }
  }
  return vus
}

/** chemin élémentaire (sommets tous distincts) de `from` à `to`, arcs dans l'ordre du tableau */
function cheminElementaire(
  net: Network,
  flow: FlowMap,
  blocked: Set<string>,
  from: NodeId,
  to: NodeId,
  interdits: Set<NodeId>,
): ChainLink[] | null {
  const vus = new Set<NodeId>([from])
  const chemin: ChainLink[] = []
  const explorer = (u: NodeId): boolean => {
    if (u === to) return true
    for (const a of net.arcs) {
      if (a.from !== u || !estPraticable(a, flow, blocked)) continue
      if (vus.has(a.to) || interdits.has(a.to)) continue
      vus.add(a.to)
      chemin.push({ arcId: a.id, dir: 1, prev: u, node: a.to })
      if (explorer(a.to)) return true
      chemin.pop()
      vus.delete(a.to)
    }
    return false
  }
  return explorer(from) ? chemin : null
}

/**
 * Chemin élémentaire de l'entrée à la sortie **passant par l'arc visé**.
 *
 * On ne se contente pas de coller « un chemin vers I₀ » et « un chemin depuis
 * J₀ » : si ces deux morceaux se croisent, un autre choix du premier morceau
 * peut très bien éviter le croisement. On explore donc avec retour arrière, en
 * ne déclarant le circuit que si aucun chemin élémentaire n'existe — bloquer un
 * arc alors qu'un chemin propre existe reviendrait à perdre de la capacité pour
 * rien. `budget` borne l'exploration, exponentielle dans le pire cas.
 */
function cheminElementaireParArc(
  net: Network,
  flow: FlowMap,
  blocked: Set<string>,
  from: NodeId,
  to: NodeId,
  vise: FlowArc,
  budget = 200000,
): ChainLink[] | null {
  const vus = new Set<NodeId>([from])
  const chemin: ChainLink[] = []
  let reste = budget
  const explorer = (u: NodeId, pris: boolean): boolean => {
    if (reste-- <= 0) return false
    if (u === to) return pris
    for (const a of net.arcs) {
      if (a.from !== u || !estPraticable(a, flow, blocked)) continue
      if (vus.has(a.to)) continue
      vus.add(a.to)
      chemin.push({ arcId: a.id, dir: 1, prev: u, node: a.to })
      if (explorer(a.to, pris || a.id === vise.id)) return true
      chemin.pop()
      vus.delete(a.to)
    }
    return false
  }
  return explorer(from, false) ? chemin : null
}

/** premier circuit d'un chemin simple non élémentaire : le segment entre deux passages */
function premierCircuit(depart: NodeId, chemin: ChainLink[]): ChainLink[] {
  const sommets = [depart, ...chemin.map((l) => l.node)]
  for (let i = 0; i < sommets.length; i++)
    for (let j = i + 1; j < sommets.length; j++)
      if (sommets[i] === sommets[j]) return chemin.slice(i, j)
  return []
}

type EtapeBloch =
  | { kind: 'fin' }
  | { kind: 'saturation'; arc: FlowArc; chain: ChainLink[]; delta: number }
  | { kind: 'blocage'; arc: FlowArc; chain: ChainLink[]; circuit: ChainLink[]; bloque: FlowArc }

function etapeBloch(net: Network, flow: FlowMap, blocked: Set<string>): EtapeBloch {
  const s = net.source!
  const t = net.sink!
  const depuisS = atteignables(net, flow, blocked, s)
  const versT = coatteignables(net, flow, blocked, t)

  // « arcs praticables » : ceux qui peuvent réellement servir, donc situés sur
  // au moins un chemin de l'entrée à la sortie
  const candidats = net.arcs.filter(
    (a) => estPraticable(a, flow, blocked) && depuisS.has(a.from) && versT.has(a.to),
  )
  if (!candidats.length) return { kind: 'fin' }

  // capacité résiduelle strictement positive la plus faible
  let choisi = candidats[0]
  for (const a of candidats)
    if (residuelle(a, flow) < residuelle(choisi, flow)) choisi = a

  // chemin élémentaire passant par (I₀, J₀) : on fait passer ρ(I₀, J₀)
  const elementaire = cheminElementaireParArc(net, flow, blocked, s, t, choisi)
  if (elementaire)
    return { kind: 'saturation', arc: choisi, chain: elementaire, delta: residuelle(choisi, flow) }

  // aucun n'existe : le chemin simple obtenu met un circuit en évidence
  const p1 = cheminElementaire(net, flow, blocked, s, choisi.from, new Set())!
  const lien: ChainLink = { arcId: choisi.id, dir: 1, prev: choisi.from, node: choisi.to }
  const p2b = cheminElementaire(net, flow, blocked, choisi.to, t, new Set())!
  const chain = [...p1, lien, ...p2b]
  const circuit = premierCircuit(s, chain)
  const index = new Map(net.arcs.map((a) => [a.id, a]))
  let bloque = index.get(circuit[0].arcId)!
  for (const l of circuit) {
    const a = index.get(l.arcId)!
    if (a.capacity < bloque.capacity) bloque = a
  }
  return { kind: 'blocage', arc: choisi, chain, circuit, bloque }
}

/** parcours en profondeur avec retour arrière, arcs suivis dans l'ordre de saisie */
function forwardDfs(
  adj: Adjacency,
  flow: FlowMap,
  u: NodeId,
  t: NodeId,
  visited: Set<NodeId>,
  path: ChainLink[],
): ChainLink[] | null {
  if (u === t) return [...path]
  visited.add(u)
  for (const arc of adj.out.get(u) ?? []) {
    if (isSaturated(arc, flow) || visited.has(arc.to)) continue
    path.push({ arcId: arc.id, dir: 1, prev: u, node: arc.to })
    const found = forwardDfs(adj, flow, arc.to, t, visited, path)
    if (found) return found
    path.pop()
  }
  return null
}

/** parcours en largeur : renvoie le chemin non saturé le plus court */
function forwardBfs(adj: Adjacency, flow: FlowMap, s: NodeId, t: NodeId): ChainLink[] | null {
  const prev = new Map<NodeId, ChainLink>()
  const seen = new Set<NodeId>([s])
  const queue: NodeId[] = [s]
  while (queue.length) {
    const u = queue.shift()!
    for (const arc of adj.out.get(u) ?? []) {
      const v = arc.to
      if (seen.has(v) || isSaturated(arc, flow)) continue
      seen.add(v)
      prev.set(v, { arcId: arc.id, dir: 1, prev: u, node: v })
      if (v === t) return rebuild(prev, t)
      queue.push(v)
    }
  }
  return null
}

function findForwardPath(
  net: Network,
  adj: Adjacency,
  flow: FlowMap,
  search: BlochSearch,
): ChainLink[] | null {
  const s = net.source!
  const t = net.sink!
  return search === 'dfs'
    ? forwardDfs(adj, flow, s, t, new Set(), [])
    : forwardBfs(adj, flow, s, t)
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 2 — FORD-FULKERSON : procédure de marquage
//
// ÉTAPE 1 du cours :
//   • marquer l'entrée du réseau (au moyen de « + ») ;
//   • marquer toute extrémité terminale J d'un arc NON SATURÉ (I, J) dont
//     l'extrémité initiale I est déjà marquée ;
//   • marquer l'extrémité initiale K de tout arc (K, L) transportant un flux
//     NON NUL dont l'extrémité terminale L est déjà marquée.
//
// ÉTAPE 2 : si l'on arrive à marquer la sortie, le flot n'est pas maximal ; on
// considère une suite de sommets marqués entre l'entrée et la sortie et on
// améliore le flot en augmentant ou diminuant, selon le sens de parcours, le
// flux des arcs joignant ces sommets.
// ─────────────────────────────────────────────────────────────────────────────

export type FordSearch = 'cours' | 'bfs'

/**
 * Version du cours : on balaie les arcs dans l'ordre du tableau en appliquant
 * les deux règles de marquage, et on s'arrête dès que la sortie est marquée —
 * exactement ce qu'on fait à la main.
 */
function markingCours(net: Network, flow: FlowMap) {
  const s = net.source!
  const t = net.sink!
  const marks: Record<NodeId, Mark> = { [s]: { sign: '+', from: null, viaArc: null } }
  const prev = new Map<NodeId, ChainLink>()

  for (let nouveau = true; nouveau && !marks[t]; ) {
    nouveau = false
    for (const arc of net.arcs) {
      // règle 2 : extrémité terminale d'un arc non saturé
      if (marks[arc.from] && !marks[arc.to] && !isSaturated(arc, flow)) {
        marks[arc.to] = { sign: '+', from: arc.from, viaArc: arc.id }
        prev.set(arc.to, { arcId: arc.id, dir: 1, prev: arc.from, node: arc.to })
        nouveau = true
        if (arc.to === t) break
      }
      // règle 3 : extrémité initiale d'un arc à flux non nul
      if (marks[arc.to] && !marks[arc.from] && (flow[arc.id] ?? 0) > 0) {
        marks[arc.from] = { sign: '-', from: arc.to, viaArc: arc.id }
        prev.set(arc.from, { arcId: arc.id, dir: -1, prev: arc.to, node: arc.from })
        nouveau = true
        if (arc.from === t) break
      }
    }
  }

  return { marks, chain: marks[t] ? rebuild(prev, t) : null }
}

/**
 * Variante d'Edmonds-Karp : marquage en largeur, qui retient la chaîne la plus
 * courte et borne le nombre d'itérations par O(V·E). Le cours ne l'impose pas,
 * mais elle protège des réseaux où un mauvais choix de chaîne multiplie les
 * itérations.
 */
function markingBfs(net: Network, adj: Adjacency, flow: FlowMap) {
  const s = net.source!
  const t = net.sink!
  const marks: Record<NodeId, Mark> = { [s]: { sign: '+', from: null, viaArc: null } }
  const prev = new Map<NodeId, ChainLink>()
  const queue: NodeId[] = [s]

  while (queue.length) {
    const u = queue.shift()!
    for (const arc of adj.out.get(u) ?? []) {
      const v = arc.to
      if (marks[v] || isSaturated(arc, flow)) continue
      marks[v] = { sign: '+', from: u, viaArc: arc.id }
      prev.set(v, { arcId: arc.id, dir: 1, prev: u, node: v })
      queue.push(v)
    }
    for (const arc of adj.in.get(u) ?? []) {
      const v = arc.from
      if (marks[v] || (flow[arc.id] ?? 0) <= 0) continue
      marks[v] = { sign: '-', from: u, viaArc: arc.id }
      prev.set(v, { arcId: arc.id, dir: -1, prev: u, node: v })
      queue.push(v)
    }
  }

  return { marks, chain: marks[t] ? rebuild(prev, t) : null }
}

function markingPass(net: Network, adj: Adjacency, flow: FlowMap, mode: FordSearch) {
  return mode === 'bfs' ? markingBfs(net, adj, flow) : markingCours(net, flow)
}

/** coupe minimale : (sommets marqués, reste) au dernier marquage */
function cutFrom(net: Network, marks: Record<NodeId, Mark>): Cut {
  const S = net.nodes.filter((n) => marks[n.id]).map((n) => n.id)
  const inS = new Set(S)
  const T = net.nodes.filter((n) => !inS.has(n.id)).map((n) => n.id)
  const arcs = net.arcs.filter((a) => inS.has(a.from) && !inS.has(a.to))
  return {
    S,
    T,
    arcs: arcs.map((a) => a.id),
    capacity: arcs.reduce((sum, a) => sum + a.capacity, 0),
  }
}

// ─────────────────────────────────────────────────────────────────────────────

export interface SolveResult {
  steps: Step[]
  maxFlow: number
  cut: Cut | null
  completeFlowValue: number
  /** vrai si la phase 2 a été coupée avant d'avoir prouvé la maximalité */
  interrupted: boolean
}

/**
 * Plafond d'itérations de la phase 2.
 *
 * Avec le marquage du cours, rien n'impose la chaîne la plus courte : la borne
 * O(V·E) d'Edmonds-Karp ne s'applique plus. Sur des capacités entières chaque
 * amélioration ajoute au moins 1 à la valeur du flot, donc la somme des
 * capacités majore le nombre d'itérations. On plafonne tout de même pour ne pas
 * bloquer l'interface, et on le dit franchement si le plafond est atteint.
 */
const PLAFOND_ABSOLU = 20000

function limiteIterations(net: Network): number {
  const sommeCapacites = net.arcs.reduce((s, a) => s + a.capacity, 0)
  return Math.min(Math.ceil(sommeCapacites) + net.arcs.length + 8, PLAFOND_ABSOLU)
}

export function validate(net: Network): string[] {
  const errors: string[] = []
  if (!net.source) errors.push('Aucune source définie.')
  if (!net.sink) errors.push('Aucun puits défini.')
  if (net.source && net.source === net.sink) errors.push('La source et le puits doivent être distincts.')
  for (const a of net.arcs) {
    if (!(a.capacity > 0)) {
      const from = net.nodes.find((n) => n.id === a.from)?.label ?? '?'
      const to = net.nodes.find((n) => n.id === a.to)?.label ?? '?'
      errors.push(`Capacité invalide sur l'arc ${from} → ${to}.`)
    }
  }
  return errors
}

export function solve(
  net: Network,
  search: BlochSearch = 'bloch',
  fordSearch: FordSearch = 'cours',
): SolveResult {
  const errors = validate(net)
  if (errors.length)
    return { steps: [], maxFlow: 0, cut: null, completeFlowValue: 0, interrupted: false }

  const adj = adjacency(net)
  const arcIndex = new Map(net.arcs.map((a) => [a.id, a]))
  const label = (id: NodeId) => net.nodes.find((n) => n.id === id)?.label ?? id
  const arcName = (id: string) => {
    const a = arcIndex.get(id)!
    return `${label(a.from)}→${label(a.to)}`
  }
  const pathText = (chain: ChainLink[]) =>
    [label(chain[0].prev), ...chain.map((l) => label(l.node))].join(' → ')

  const steps: Step[] = []
  let flow = zeroFlow(net)
  let id = 0

  steps.push({
    id: id++,
    phase: 'init',
    iteration: 0,
    title: 'Réseau initial',
    lines: [
      `Flot nul : f(u,v) = 0 sur les ${net.arcs.length} arcs.`,
      `Source ${label(net.source!)}, puits ${label(net.sink!)}.`,
      'On vérifiera à chaque étape la conservation du flot en tout sommet intermédiaire.',
    ],
    flow,
    chain: null,
    delta: null,
    marks: null,
    value: 0,
    cut: null,
    blocked: [],
    blocage: null,
  })

  // ── Phase 1 : flot complet (Bloch) ─────────────────────────────────────────
  let iteration = 0
  // chaque étape sature un arc ou en bloque un, définitivement : 2·|A| suffit
  const guard = 2 * net.arcs.length + 8
  const blocked = new Set<string>()

  while (iteration < guard) {
    if (search === 'bloch') {
      const etape = etapeBloch(net, flow, blocked)
      if (etape.kind === 'fin') break
      iteration++

      if (etape.kind === 'blocage') {
        blocked.add(etape.bloque.id)
        steps.push({
          id: id++,
          phase: 'bloch',
          iteration,
          title: `Bloch — circuit détecté`,
          lines: [
            `Arc de plus faible capacité résiduelle : ${arcName(etape.arc.id)}, ρ = ${residuelle(etape.arc, flow)}.`,
            `Le chemin simple qui l'emprunte, ${pathText(etape.chain)}, n'est pas élémentaire : il repasse par un sommet.`,
            `Circuit mis en évidence : ${etape.circuit.map((l) => arcName(l.arcId)).join(', ')}.`,
            `On bloque son arc de plus faible capacité, ${arcName(etape.bloque.id)} (capacité ${etape.bloque.capacity}), et on reprend.`,
            `Valeur du flot inchangée : ${flowValue(net, flow)}`,
          ],
          flow,
          chain: etape.chain,
          delta: null,
          marks: null,
          value: flowValue(net, flow),
          cut: null,
          blocked: [...blocked],
          blocage: etape.bloque.id,
        })
        continue
      }

      const before = flow
      flow = applyChain(etape.chain, flow, etape.delta)
      const satures = etape.chain
        .filter((l) => isSaturated(arcIndex.get(l.arcId)!, flow))
        .map((l) => arcName(l.arcId))
      steps.push({
        id: id++,
        phase: 'bloch',
        iteration,
        title: `Bloch — chemin ${iteration}`,
        lines: [
          `Arc de plus faible capacité résiduelle strictement positive : ${arcName(etape.arc.id)}, ρ(I₀,J₀) = ${etape.delta}.`,
          `Chemin élémentaire passant par cet arc : ${pathText(etape.chain)}`,
          `On fait passer ρ(I₀,J₀) = ${etape.delta} sur ses ${etape.chain.length} arcs, et ρ ← ρ − ${etape.delta}.`,
          `Arc(s) désormais saturé(s) : ${satures.join(', ')}.`,
          `Valeur du flot : ${flowValue(net, before)} → ${flowValue(net, flow)}`,
        ],
        flow,
        chain: etape.chain,
        delta: etape.delta,
        marks: null,
        value: flowValue(net, flow),
        cut: null,
        blocked: [...blocked],
        blocage: null,
      })
      continue
    }

    // variantes simplifiées : on choisit un chemin, puis on le sature par son goulot
    const chain = findForwardPath(net, adj, flow, search)
    if (!chain) break
    const delta = bottleneck(chain, arcIndex, flow)
    if (delta <= 0) break
    const before = flow
    flow = applyChain(chain, flow, delta)
    iteration++
    const saturated = chain
      .filter((l) => isSaturated(arcIndex.get(l.arcId)!, flow))
      .map((l) => arcName(l.arcId))
    steps.push({
      id: id++,
      phase: 'bloch',
      iteration,
      title: `Bloch — chemin ${iteration}`,
      lines: [
        `Chemin non saturé : ${pathText(chain)}`,
        `Goulot d'étranglement δ = min(c − f) = ${delta}`,
        `On ajoute ${delta} sur chacun des ${chain.length} arcs du chemin.`,
        saturated.length
          ? `Arc(s) désormais saturé(s) : ${saturated.join(', ')}.`
          : 'Aucun arc saturé sur ce chemin (capacités restantes).',
        `Valeur du flot : ${flowValue(net, before)} → ${flowValue(net, flow)}`,
      ],
      flow,
      chain,
      delta,
      marks: null,
      value: flowValue(net, flow),
      cut: null,
      blocked: [...blocked],
      blocage: null,
    })
  }

  const completeFlowValue = flowValue(net, flow)
  const saturatedArcs = net.arcs.filter((a) => isSaturated(a, flow))
  steps.push({
    id: id++,
    phase: 'bloch',
    iteration: 0,
    title: 'Flot complet obtenu',
    lines: [
      blocked.size
        ? `Plus aucun arc praticable ne subsiste sur un chemin de la source au puits (${blocked.size} arc(s) bloqué(s) : ${[...blocked].map(arcName).join(', ')}).`
        : "Plus aucun chemin de la source au puits n'est entièrement non saturé.",
      `Le flot est donc complet, de valeur ${completeFlowValue}.`,
      saturatedArcs.length
        ? `Arcs saturés : ${saturatedArcs.map((a) => arcName(a.id)).join(', ')}.`
        : 'Aucun arc saturé.',
      'Attention : complet ne veut pas dire maximal. On passe à Ford-Fulkerson, qui pourra annuler du flot en remontant certains arcs à contre-sens.',
    ],
    flow,
    chain: null,
    delta: null,
    marks: null,
    value: completeFlowValue,
    cut: null,
    blocked: [...blocked],
    blocage: null,
  })

  // ── Phase 2 : flot maximal (Ford-Fulkerson) ────────────────────────────────
  iteration = 0
  let lastMarks: Record<NodeId, Mark> = {}
  let interrupted = false
  const limite = limiteIterations(net)
  for (;;) {
    if (iteration >= limite) {
      interrupted = true
      break
    }
    const { marks, chain } = markingPass(net, adj, flow, fordSearch)
    lastMarks = marks
    if (!chain) break
    const delta = bottleneck(chain, arcIndex, flow)
    if (delta <= 0) break
    const before = flow
    flow = applyChain(chain, flow, delta)
    iteration++
    const backwards = chain.filter((l) => l.dir === -1)
    const markLine = net.nodes
      .filter((n) => marks[n.id])
      .map((n) => {
        const m = marks[n.id]
        return m.from === null
          ? `${n.label} : +`
          : `${n.label} : ${m.sign === '+' ? '+' : '−'}${label(m.from)}`
      })
      .join('   ')
    steps.push({
      id: id++,
      phase: 'ford',
      iteration,
      title: `Ford-Fulkerson — chaîne améliorante ${iteration}`,
      lines: [
        `Marquage : ${markLine}`,
        `Le puits ${label(net.sink!)} est marqué : chaîne ${pathText(chain)}`,
        backwards.length
          ? `Arc(s) remonté(s) à contre-sens : ${backwards.map((l) => arcName(l.arcId)).join(', ')} — on y retranche du flot pour le réorienter.`
          : 'Chaîne entièrement en marche avant.',
        `δ = min(c − f sur les arcs +, f sur les arcs −) = ${delta}`,
        `Valeur du flot : ${flowValue(net, before)} → ${flowValue(net, flow)}`,
      ],
      flow,
      chain,
      delta,
      marks,
      value: flowValue(net, flow),
      cut: null,
      blocked: [...blocked],
      blocage: null,
    })
  }

  const maxFlow = flowValue(net, flow)
  // Si l'on s'est arrêté sur le plafond, le dernier marquage atteignait encore
  // la sortie : il ne définit aucune coupe et ne prouve rien.
  const cut = interrupted ? null : cutFrom(net, lastMarks)
  const cutLabels = (ids: NodeId[]) => `{${ids.map(label).join(', ')}}`
  steps.push({
    id: id++,
    phase: 'done',
    iteration: 0,
    title: interrupted ? `Calcul interrompu à ${maxFlow}` : `Flot maximal = ${maxFlow}`,
    lines: interrupted
      ? [
          `La phase 2 a dépassé ${limite} chaînes améliorantes et a été arrêtée.`,
          `La valeur ${maxFlow} est un minorant du flot maximal, pas le flot maximal : aucune coupe ne vient la certifier.`,
          "Le marquage du cours ne privilégie aucune chaîne ; sur ce réseau, ce choix multiplie les itérations. Basculez la phase 2 sur « plus courte chaîne » (Edmonds-Karp), qui borne leur nombre par O(V·E).",
        ]
      : [
          `Le marquage s'arrête sans atteindre ${label(net.sink!)} : il n'existe plus de chaîne améliorante, le flot est maximal.`,
          `Coupe minimale S = ${cutLabels(cut!.S)}, T = ${cutLabels(cut!.T)}.`,
          cut!.arcs.length
            ? `Arcs de la coupe (tous saturés) : ${cut!.arcs.map(arcName).join(', ')} — capacité ${cut!.capacity}.`
            : 'La coupe ne contient aucun arc.',
          `Théorème flot-max / coupe-min : valeur du flot ${maxFlow} = capacité de la coupe ${cut!.capacity}. ${maxFlow === cut!.capacity ? 'Optimalité certifiée.' : 'Incohérence détectée.'}`,
          completeFlowValue < maxFlow
            ? `Bilan : Bloch s'était arrêté à ${completeFlowValue}, Ford-Fulkerson a gagné ${maxFlow - completeFlowValue} de plus.`
            : "Bilan : ici le flot complet était déjà maximal, Ford-Fulkerson n'a fait que le certifier.",
        ],
    flow,
    chain: null,
    delta: null,
    marks: interrupted ? null : lastMarks,
    value: maxFlow,
    cut,
    blocked: [...blocked],
    blocage: null,
  })

  return { steps, maxFlow, cut, completeFlowValue, interrupted }
}
