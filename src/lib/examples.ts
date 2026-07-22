import type { Network } from './types'

export interface Example {
  key: string
  name: string
  note: string
  network: Network
}

/**
 * L'ordre de déclaration des arcs compte : c'est celui que suit le parcours en
 * profondeur de la phase 1, donc il détermine le flot complet obtenu.
 *
 * Le premier de la liste est chargé au démarrage.
 */
export const examples: Example[] = [
  {
    key: 'td04',
    name: 'TD n°4 — réseau de transport',
    note: 'Dix sommets, vingt arcs, de A vers J. Flot complet 85, flot maximal 105, coupe minimale {A, D}.',
    network: {
      nodes: [
        { id: 'A', label: 'A', x: 70, y: 300 },
        { id: 'B', label: 'B', x: 215, y: 160 },
        { id: 'C', label: 'C', x: 425, y: 115 },
        { id: 'D', label: 'D', x: 280, y: 425 },
        { id: 'E', label: 'E', x: 375, y: 295 },
        { id: 'F', label: 'F', x: 600, y: 262 },
        { id: 'G', label: 'G', x: 545, y: 410 },
        { id: 'H', label: 'H', x: 765, y: 400 },
        { id: 'I', label: 'I', x: 775, y: 138 },
        { id: 'J', label: 'J', x: 905, y: 268 },
      ],
      arcs: [
        { id: 'AB', from: 'A', to: 'B', capacity: 60 },
        { id: 'AE', from: 'A', to: 'E', capacity: 25 },
        { id: 'AD', from: 'A', to: 'D', capacity: 40 },
        { id: 'BC', from: 'B', to: 'C', capacity: 40 },
        { id: 'BE', from: 'B', to: 'E', capacity: 30 },
        { id: 'CI', from: 'C', to: 'I', capacity: 50 },
        { id: 'CF', from: 'C', to: 'F', capacity: 20 },
        { id: 'EC', from: 'E', to: 'C', capacity: 15 },
        { id: 'ED', from: 'E', to: 'D', capacity: 20 },
        { id: 'EG', from: 'E', to: 'G', capacity: 10 },
        { id: 'EH', from: 'E', to: 'H', capacity: 20 },
        { id: 'DG', from: 'D', to: 'G', capacity: 20 },
        { id: 'GF', from: 'G', to: 'F', capacity: 15 },
        { id: 'GH', from: 'G', to: 'H', capacity: 30 },
        { id: 'FE', from: 'F', to: 'E', capacity: 10 },
        { id: 'FI', from: 'F', to: 'I', capacity: 5 },
        { id: 'FH', from: 'F', to: 'H', capacity: 10 },
        { id: 'IJ', from: 'I', to: 'J', capacity: 60 },
        { id: 'IH', from: 'I', to: 'H', capacity: 20 },
        { id: 'HJ', from: 'H', to: 'J', capacity: 55 },
      ],
      source: 'A',
      sink: 'J',
    },
  },
  {
    key: 'td05',
    name: 'TD n°5 — alimentation en eau',
    note: 'Quatre réserves (A, B, C, D) alimentent trois villes (J, K, L). Multi-sources et multi-puits, ramenés à une source unique Σ et un puits unique Ω.',
    network: {
      nodes: [
        { id: 'S', label: 'Σ', x: 60, y: 300 },
        { id: 'A', label: 'A', x: 250, y: 110 },
        { id: 'B', label: 'B', x: 215, y: 245 },
        { id: 'C', label: 'C', x: 250, y: 375 },
        { id: 'D', label: 'D', x: 235, y: 500 },
        { id: 'E', label: 'E', x: 400, y: 90 },
        { id: 'F', label: 'F', x: 410, y: 280 },
        { id: 'G', label: 'G', x: 420, y: 470 },
        { id: 'H', label: 'H', x: 600, y: 120 },
        { id: 'I', label: 'I', x: 580, y: 330 },
        { id: 'J', label: 'J', x: 790, y: 150 },
        { id: 'K', label: 'K', x: 760, y: 330 },
        { id: 'L', label: 'L', x: 700, y: 470 },
        { id: 'T', label: 'Ω', x: 930, y: 300 },
      ],
      arcs: [
        // réserves journalières disponibles (arcs de la source fictive)
        { id: 'SA', from: 'S', to: 'A', capacity: 15 },
        { id: 'SB', from: 'S', to: 'B', capacity: 10 },
        { id: 'SC', from: 'S', to: 'C', capacity: 15 },
        { id: 'SD', from: 'S', to: 'D', capacity: 15 },
        // canalisations (débits maximaux en milliers de m³ par jour)
        { id: 'BA', from: 'B', to: 'A', capacity: 5 },
        { id: 'AE', from: 'A', to: 'E', capacity: 7 },
        { id: 'BF', from: 'B', to: 'F', capacity: 5 },
        { id: 'EF', from: 'E', to: 'F', capacity: 5 },
        { id: 'EH', from: 'E', to: 'H', capacity: 4 },
        { id: 'EI', from: 'E', to: 'I', capacity: 15 },
        { id: 'CF', from: 'C', to: 'F', capacity: 10 },
        { id: 'CG', from: 'C', to: 'G', capacity: 7 },
        { id: 'DG', from: 'D', to: 'G', capacity: 10 },
        { id: 'FI', from: 'F', to: 'I', capacity: 15 },
        { id: 'FG', from: 'F', to: 'G', capacity: 5 },
        { id: 'GI', from: 'G', to: 'I', capacity: 15 },
        { id: 'IH', from: 'I', to: 'H', capacity: 7 },
        { id: 'IK', from: 'I', to: 'K', capacity: 30 },
        { id: 'IL', from: 'I', to: 'L', capacity: 4 },
        { id: 'HJ', from: 'H', to: 'J', capacity: 7 },
        { id: 'KJ', from: 'K', to: 'J', capacity: 10 },
        // demandes journalières maximales (arcs vers le puits fictif)
        { id: 'JT', from: 'J', to: 'T', capacity: 15 },
        { id: 'KT', from: 'K', to: 'T', capacity: 20 },
        { id: 'LT', from: 'L', to: 'T', capacity: 15 },
      ],
      source: 'S',
      sink: 'T',
    },
  },
  {
    key: 'bloc-vs-ff',
    name: 'Bloch ≠ maximal',
    note: 'Le flot complet vaut 4, le flot maximal 7. Ford-Fulkerson doit annuler du flot sur A→C.',
    network: {
      nodes: [
        { id: 's', label: 's', x: 110, y: 240 },
        { id: 'a', label: 'A', x: 290, y: 130 },
        { id: 'b', label: 'B', x: 290, y: 360 },
        { id: 'c', label: 'C', x: 470, y: 270 },
        { id: 't', label: 't', x: 650, y: 190 },
      ],
      arcs: [
        { id: 'e1', from: 's', to: 'a', capacity: 4 },
        { id: 'e2', from: 'a', to: 'c', capacity: 4 },
        { id: 'e3', from: 'c', to: 't', capacity: 4 },
        { id: 'e4', from: 's', to: 'b', capacity: 3 },
        { id: 'e5', from: 'b', to: 'c', capacity: 3 },
        { id: 'e6', from: 'a', to: 't', capacity: 5 },
      ],
      source: 's',
      sink: 't',
    },
  },
  {
    key: 'six-sommets',
    name: 'Petit réseau à six sommets',
    note: 'Flot complet 17, flot maximal 19, coupe minimale {s, B}.',
    network: {
      nodes: [
        { id: 's', label: 's', x: 100, y: 250 },
        { id: 'a', label: 'A', x: 270, y: 140 },
        { id: 'b', label: 'B', x: 270, y: 370 },
        { id: 'c', label: 'C', x: 450, y: 140 },
        { id: 'd', label: 'D', x: 450, y: 370 },
        { id: 't', label: 't', x: 630, y: 250 },
      ],
      arcs: [
        { id: 'e1', from: 's', to: 'a', capacity: 10 },
        { id: 'e2', from: 's', to: 'b', capacity: 10 },
        { id: 'e3', from: 'a', to: 'b', capacity: 2 },
        { id: 'e4', from: 'a', to: 'c', capacity: 4 },
        { id: 'e5', from: 'a', to: 'd', capacity: 8 },
        { id: 'e6', from: 'b', to: 'd', capacity: 9 },
        { id: 'e7', from: 'd', to: 'c', capacity: 6 },
        { id: 'e8', from: 'c', to: 't', capacity: 10 },
        { id: 'e9', from: 'd', to: 't', capacity: 10 },
      ],
      source: 's',
      sink: 't',
    },
  },
  {
    key: 'deja-maximal',
    name: 'Complet = maximal',
    note: "Ici la phase 1 tombe déjà sur l'optimum : Ford-Fulkerson ne fait que le certifier.",
    network: {
      nodes: [
        { id: 's', label: 's', x: 140, y: 250 },
        { id: 'a', label: 'A', x: 360, y: 140 },
        { id: 'b', label: 'B', x: 360, y: 370 },
        { id: 't', label: 't', x: 580, y: 250 },
      ],
      arcs: [
        { id: 'e1', from: 's', to: 'a', capacity: 3 },
        { id: 'e2', from: 'a', to: 't', capacity: 2 },
        { id: 'e3', from: 'a', to: 'b', capacity: 2 },
        { id: 'e4', from: 's', to: 'b', capacity: 2 },
        { id: 'e5', from: 'b', to: 't', capacity: 3 },
      ],
      source: 's',
      sink: 't',
    },
  },
]

export function cloneNetwork(net: Network): Network {
  return {
    nodes: net.nodes.map((n) => ({ ...n })),
    arcs: net.arcs.map((a) => ({ ...a })),
    source: net.source,
    sink: net.sink,
  }
}

export const defaultNetwork = () => cloneNetwork(examples[0].network)
