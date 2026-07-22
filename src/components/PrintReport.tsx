import { GraphCanvas } from './GraphCanvas'
import type { BlochSearch, FordSearch, SolveResult } from '../lib/solver'
import type { ChainLink, Network, NodeId, Step } from '../lib/types'

interface Props {
  net: Network
  netName: string
  solution: SolveResult
  search: BlochSearch
  fordSearch: FordSearch
}

const GRAPH = { w: 900, h: 470 }

/**
 * Document destiné à l'impression : masqué à l'écran, il remplace l'application
 * dans la feuille `@media print`. Il contient l'intégralité des deux phases,
 * pas seulement l'étape affichée.
 */
export function PrintReport({ net, netName, solution, search, fordSearch }: Props) {
  const { steps } = solution
  const label = (id: NodeId) => net.nodes.find((n) => n.id === id)?.label ?? id
  const arcOf = (id: string) => net.arcs.find((a) => a.id === id)!
  const arcName = (id: string) => {
    const a = arcOf(id)
    return `${label(a.from)}→${label(a.to)}`
  }
  const chainText = (chain: ChainLink[]) =>
    [label(chain[0].prev), ...chain.map((l) => label(l.node))].join(' → ')

  const blochSteps = steps.filter((s) => s.phase === 'bloch' && s.iteration > 0)
  const blochEnd = steps.find((s) => s.phase === 'bloch' && s.iteration === 0)
  const fordSteps = steps.filter((s) => s.phase === 'ford')
  const final = steps[steps.length - 1]
  const cut = final?.cut

  /** arcs saturés apparus à cette étape et pas à la précédente */
  const newlySaturated = (s: Step, prev: Step | undefined) =>
    net.arcs
      .filter((a) => (s.flow[a.id] ?? 0) >= a.capacity && (!prev || (prev.flow[a.id] ?? 0) < a.capacity))
      .map((a) => arcName(a.id))

  return (
    <article class="print-report">
      <header class="pr-head">
        <div>
          <h1>Problème de flot maximal</h1>
          <p class="pr-sub">
            Flot complet par l'algorithme de Manuel Bloch, puis flot maximal par l'algorithme de
            Ford-Fulkerson
          </p>
        </div>
        <div class="pr-meta">
          <div>
            <b>Réseau</b> {netName}
          </div>
          <div>
            <b>Source</b> {label(net.source!)} · <b>Puits</b> {label(net.sink!)}
          </div>
          <div>
            {net.nodes.length} sommets · {net.arcs.length} arcs
          </div>
          <div>
            Phase 1 {search === 'bloch' ? 'Bloch' : search === 'dfs' ? 'chemins en profondeur' : 'chemins en largeur'} · phase 2{' '}
            {fordSearch === 'cours' ? 'marquage du cours' : 'plus courte chaîne'}
          </div>
          <div>{new Date().toLocaleDateString('fr-FR')}</div>
        </div>
      </header>

      <section class="pr-results">
        <div>
          <span>Flot complet</span>
          <strong>{solution.completeFlowValue}</strong>
        </div>
        <div>
          <span>Flot maximal</span>
          <strong>{solution.maxFlow}</strong>
        </div>
        <div>
          <span>Coupe minimale</span>
          <strong>{cut?.capacity ?? '—'}</strong>
        </div>
      </section>

      <section class="pr-section">
        <h2>Phase 1 — Recherche d'un flot complet (Manuel Bloch)</h2>
        <p class="pr-note">
          On pose φ(I,J) = 0, donc ρ(I,J) = C(I,J). À chaque étape on retient l'arc praticable
          dont la capacité résiduelle strictement positive ρ(I₀,J₀) est la plus faible, on trace un
          chemin élémentaire de {label(net.source!)} à {label(net.sink!)} passant par cet arc, et on
          y fait passer ρ(I₀,J₀) : l'arc retenu est donc saturé exactement. Tout se fait en marche
          avant, aucun flot déjà placé n'est remis en cause.
        </p>
        <table class="pr-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Chemin non saturé</th>
              <th class="num">δ</th>
              <th>Arcs saturés</th>
              <th class="num">Flot</th>
            </tr>
          </thead>
          <tbody>
            {blochSteps.map((s, i) => (
              <tr key={s.id}>
                <td class="num">{s.iteration}</td>
                <td class="path">{s.chain ? chainText(s.chain) : '—'}</td>
                <td class="num">{s.delta}</td>
                <td>{newlySaturated(s, blochSteps[i - 1] ?? steps[0]).join(', ') || '—'}</td>
                <td class="num">{s.value}</td>
              </tr>
            ))}
            <tr class="total">
              <td colSpan={4}>Flot complet</td>
              <td class="num">{solution.completeFlowValue}</td>
            </tr>
          </tbody>
        </table>
        {blochEnd && (
          <p class="pr-note">
            Arcs saturés à l'issue de la phase 1 :{' '}
            {net.arcs
              .filter((a) => (blochEnd.flow[a.id] ?? 0) >= a.capacity)
              .map((a) => arcName(a.id))
              .join(', ') || 'aucun'}
            .
          </p>
        )}
        <figure class="pr-figure">
          <GraphCanvas
            net={net}
            flow={blochEnd?.flow ?? {}}
            step={null}
            locked
            fixedSize={GRAPH}
          />
          <figcaption>
            Flot complet, de valeur {solution.completeFlowValue}. Les arcs saturés sont en rouge.
          </figcaption>
        </figure>
      </section>

      <section class="pr-section pr-break">
        <h2>Phase 2 — Obtention du flot maximal (Ford-Fulkerson)</h2>
        <p class="pr-note">
          On repart du flot complet. La source reçoit la marque <b>+</b>. Depuis un sommet marqué
          i, un sommet j non marqué reçoit <b>+i</b> si l'arc (i, j) vérifie f &lt; c, et{' '}
          <b>−i</b> si l'arc (j, i) vérifie f &gt; 0 — ce dernier cas permet d'annuler du flot
          déjà placé. Si le puits est marqué, on dispose d'une chaîne améliorante. Le marquage
          s'arrête dès que le puits est atteint : un sommet sans marque n'a pas été examiné, sauf
          à la dernière itération où le marquage va jusqu'à épuisement et délimite la coupe.
        </p>
        {fordSteps.length === 0 ? (
          <p class="pr-note">
            Aucune chaîne améliorante : le flot complet était déjà maximal.
          </p>
        ) : (
          <table class="pr-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Marquage</th>
                <th>Chaîne améliorante</th>
                <th class="num">δ</th>
                <th class="num">Flot</th>
              </tr>
            </thead>
            <tbody>
              {fordSteps.map((s) => (
                <tr key={s.id}>
                  <td class="num">{s.iteration}</td>
                  <td class="marks">
                    {net.nodes
                      .filter((n) => s.marks?.[n.id])
                      .map((n) => {
                        const m = s.marks![n.id]
                        return m.from === null
                          ? `${n.label}: +`
                          : `${n.label}: ${m.sign === '+' ? '+' : '−'}${label(m.from)}`
                      })
                      .join('   ')}
                  </td>
                  <td class="path">
                    {s.chain ? chainText(s.chain) : '—'}
                    {s.chain?.some((l) => l.dir === -1) && (
                      <div class="pr-back">
                        à contre-sens :{' '}
                        {s.chain
                          .filter((l) => l.dir === -1)
                          .map((l) => arcName(l.arcId))
                          .join(', ')}
                      </div>
                    )}
                  </td>
                  <td class="num">{s.delta}</td>
                  <td class="num">{s.value}</td>
                </tr>
              ))}
              <tr class="total">
                <td colSpan={4}>Flot maximal</td>
                <td class="num">{solution.maxFlow}</td>
              </tr>
            </tbody>
          </table>
        )}
        <figure class="pr-figure">
          <GraphCanvas net={net} flow={final.flow} step={final} locked fixedSize={GRAPH} />
          <figcaption>
            Flot maximal, de valeur {solution.maxFlow}. En tireté ambré, les arcs de la coupe
            minimale.
          </figcaption>
        </figure>
      </section>

      <section class="pr-section">
        <h2>Résultat</h2>
        <div class="pr-cols">
          <div>
            <h3>Flot maximal par arc</h3>
            <table class="pr-table">
              <thead>
                <tr>
                  <th>Arc</th>
                  <th class="num">Flot</th>
                  <th class="num">Capacité</th>
                  <th>État</th>
                </tr>
              </thead>
              <tbody>
                {net.arcs.map((a) => {
                  const f = final.flow[a.id] ?? 0
                  return (
                    <tr key={a.id}>
                      <td>
                        {label(a.from)} → {label(a.to)}
                      </td>
                      <td class="num">{f}</td>
                      <td class="num">{a.capacity}</td>
                      <td>{f >= a.capacity ? 'saturé' : f === 0 ? 'vide' : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div>
            <h3>Coupe minimale</h3>
            {cut && (
              <>
                <p class="pr-note">
                  S = {'{'}
                  {cut.S.map(label).join(', ')}
                  {'}'}
                  <br />T = {'{'}
                  {cut.T.map(label).join(', ')}
                  {'}'}
                </p>
                <table class="pr-table">
                  <thead>
                    <tr>
                      <th>Arc de la coupe</th>
                      <th class="num">Capacité</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cut.arcs.map((id) => (
                      <tr key={id}>
                        <td>{arcName(id)}</td>
                        <td class="num">{arcOf(id).capacity}</td>
                      </tr>
                    ))}
                    <tr class="total">
                      <td>Capacité de la coupe</td>
                      <td class="num">{cut.capacity}</td>
                    </tr>
                  </tbody>
                </table>
                <p class="pr-theorem">
                  Théorème flot-max / coupe-min : la valeur du flot ({solution.maxFlow}) est égale à
                  la capacité de la coupe minimale ({cut.capacity}). Le flot est donc maximal et
                  l'optimalité est certifiée.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </article>
  )
}
