import type { Selection } from './GraphCanvas'
import type { BlochSearch, FordSearch } from '../lib/solver'
import type { Network, NodeId } from '../lib/types'

interface Props {
  net: Network
  selection: Selection
  errors: string[]
  search: BlochSearch
  onSearch: (s: BlochSearch) => void
  fordSearch: FordSearch
  onFordSearch: (s: FordSearch) => void
  onSelect: (s: Selection) => void
  onRenameNode: (id: NodeId, label: string) => void
  onSetRole: (id: NodeId, role: 'source' | 'sink') => void
  onDeleteNode: (id: NodeId) => void
  onSetCapacity: (id: string, capacity: number) => void
  onDeleteArc: (id: string) => void
}

export function Inspector(props: Props) {
  const { net, selection, errors } = props
  const label = (id: NodeId) => net.nodes.find((n) => n.id === id)?.label ?? '?'
  const node = selection?.kind === 'node' ? net.nodes.find((n) => n.id === selection.id) : null
  const arc = selection?.kind === 'arc' ? net.arcs.find((a) => a.id === selection.id) : null

  return (
    <div class="panel">
      <div class="panel__section">
        <h2>Construire le réseau</h2>
        <ul class="help">
          <li>
            <b>Double-clic</b> sur le fond : nouveau sommet
          </li>
          <li>
            <b>Glisser</b> le disque : déplacer · <b>glisser depuis le halo</b> : créer un arc
          </li>
          <li>
            <b>Clic</b> sur un arc : modifier sa capacité
          </li>
        </ul>
      </div>

      {node && (
        <div class="panel__section">
          <h2>Sommet sélectionné</h2>
          <label class="field">
            <span>Nom</span>
            <input
              value={node.label}
              maxLength={4}
              onInput={(e) => props.onRenameNode(node.id, (e.target as HTMLInputElement).value)}
            />
          </label>
          <div class="row">
            <button
              class={net.source === node.id ? 'chip chip--on' : 'chip'}
              onClick={() => props.onSetRole(node.id, 'source')}
            >
              Source
            </button>
            <button
              class={net.sink === node.id ? 'chip chip--on' : 'chip'}
              onClick={() => props.onSetRole(node.id, 'sink')}
            >
              Puits
            </button>
            <button class="chip chip--danger" onClick={() => props.onDeleteNode(node.id)}>
              Supprimer
            </button>
          </div>
        </div>
      )}

      {arc && (
        <div class="panel__section">
          <h2>
            Arc {label(arc.from)} → {label(arc.to)}
          </h2>
          <label class="field">
            <span>Capacité</span>
            <input
              type="number"
              min={1}
              step={1}
              value={arc.capacity}
              onInput={(e) =>
                props.onSetCapacity(arc.id, Number((e.target as HTMLInputElement).value))
              }
            />
          </label>
          <div class="row">
            <button class="chip chip--danger" onClick={() => props.onDeleteArc(arc.id)}>
              Supprimer l'arc
            </button>
          </div>
        </div>
      )}

      <div class="panel__section">
        <h2>
          Arcs <span class="count">{net.arcs.length}</span>
        </h2>
        {net.arcs.length === 0 ? (
          <p class="muted">Aucun arc.</p>
        ) : (
          <table class="arcs-table">
            <thead>
              <tr>
                <th>Arc</th>
                <th>Capacité</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {net.arcs.map((a, i) => (
                <tr
                  key={a.id}
                  class={selection?.kind === 'arc' && selection.id === a.id ? 'is-sel' : ''}
                  onClick={() => props.onSelect({ kind: 'arc', id: a.id })}
                >
                  <td>
                    <span class="ord">{i + 1}</span>
                    {label(a.from)} → {label(a.to)}
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={a.capacity}
                      onInput={(e) =>
                        props.onSetCapacity(a.id, Number((e.target as HTMLInputElement).value))
                      }
                    />
                  </td>
                  <td>
                    <button class="icon-btn" title="Supprimer" onClick={() => props.onDeleteArc(a.id)}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p class="muted small">
          L'ordre du tableau est celui que suit le parcours en profondeur de la phase 1 : il
          détermine le flot complet obtenu.
        </p>
      </div>

      <div class="panel__section">
        <h2>Phase 1 — construction du flot complet</h2>
        <div class="row">
          <button
            class={props.search === 'bloch' ? 'chip chip--on' : 'chip'}
            onClick={() => props.onSearch('bloch')}
          >
            Bloch (cours)
          </button>
          <button
            class={props.search === 'dfs' ? 'chip chip--on' : 'chip'}
            onClick={() => props.onSearch('dfs')}
          >
            Chemins, profondeur
          </button>
          <button
            class={props.search === 'bfs' ? 'chip chip--on' : 'chip'}
            onClick={() => props.onSearch('bfs')}
          >
            Chemins, largeur
          </button>
        </div>
        <p class="muted small">
          <b>Bloch</b> est la procédure de la fiche : on retient l'arc dont la capacité résiduelle
          ρ(I₀,J₀) est la plus faible, on trace un chemin élémentaire qui l'emprunte et on y fait
          passer ρ(I₀,J₀). Si aucun chemin élémentaire n'existe, le circuit mis en évidence voit
          son arc le plus faible bloqué. Les deux autres modes sont la simplification courante —
          on choisit un chemin puis on le sature par son goulot — utile pour comparer.
        </p>
      </div>

      <div class="panel__section">
        <h2>Phase 2 — recherche des chaînes</h2>
        <div class="row">
          <button
            class={props.fordSearch === 'cours' ? 'chip chip--on' : 'chip'}
            onClick={() => props.onFordSearch('cours')}
          >
            Marquage du cours
          </button>
          <button
            class={props.fordSearch === 'bfs' ? 'chip chip--on' : 'chip'}
            onClick={() => props.onFordSearch('bfs')}
          >
            Plus courte chaîne
          </button>
        </div>
        <p class="muted small">
          Le marquage du cours balaie les arcs dans l'ordre du tableau et s'arrête dès que le puits
          est marqué : c'est la procédure de la fiche, celle qu'on applique à la main. La plus
          courte chaîne (Edmonds-Karp) donne le même flot maximal mais borne le nombre d'itérations
          par O(V·E) — utile si le marquage du cours part en boucle sur un gros réseau.
        </p>
      </div>

      {errors.length > 0 && (
        <div class="panel__section errors">
          <h2>À corriger</h2>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
