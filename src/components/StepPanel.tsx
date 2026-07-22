import type { Network, NodeId, Step } from '../lib/types'

interface Props {
  net: Network
  step: Step
  steps: Step[]
  completeFlowValue: number
  maxFlow: number
  /** indice de l'étape la plus avancée atteinte : rien au-delà n'est dévoilé */
  seen: number
  onEdit: () => void
  onExport: () => void
}

const PHASE_LABEL: Record<Step['phase'], string> = {
  init: 'Départ',
  bloch: 'Phase 1 — Manuel Bloch',
  ford: 'Phase 2 — Ford-Fulkerson',
  done: 'Résultat',
}

export function StepPanel(props: Props) {
  const { net, step, steps } = props
  const label = (id: NodeId) => net.nodes.find((n) => n.id === id)?.label ?? id
  const arcOf = (id: string) => net.arcs.find((a) => a.id === id)!

  const blochSteps = steps.filter((s) => s.phase === 'bloch' && s.iteration > 0).length
  const fordSteps = steps.filter((s) => s.phase === 'ford').length

  // On ne dévoile un résultat qu'une fois l'étape qui l'établit atteinte : avant,
  // l'algorithme lui-même ne le connaît pas.
  const blochEnd = steps.findIndex((s) => s.phase === 'bloch' && s.iteration === 0)
  const saitComplet = blochEnd >= 0 && props.seen >= blochEnd
  const saitMaximal = props.seen >= steps.length - 1

  return (
    <div class="panel">
      <div class="panel__section">
        <div class="row row--between">
          <span class={`phase phase--${step.phase}`}>{PHASE_LABEL[step.phase]}</span>
          <div class="row">
            <button class="chip" onClick={props.onEdit}>
              Modifier le réseau
            </button>
            <button class="chip chip--accent" onClick={props.onExport} title="Rapport complet des deux phases">
              Exporter en PDF
            </button>
          </div>
        </div>
        <h2 class="step-title">{step.title}</h2>

        {step.chain && (
          <div class="chain">
            <span class="chain__node">{label(step.chain[0].prev)}</span>
            {step.chain.map((link) => {
              const arc = arcOf(link.arcId)
              return (
                <span key={link.arcId} class="chain__seg">
                  <span class={`chain__arrow chain__arrow--${link.dir === 1 ? 'fwd' : 'back'}`}>
                    <span class="chain__sign">{link.dir === 1 ? '+' : '−'}</span>
                    <span class="chain__cap">
                      {step.flow[arc.id]}/{arc.capacity}
                    </span>
                  </span>
                  <span class="chain__node">{label(link.node)}</span>
                </span>
              )
            })}
            {step.delta !== null && <span class="chain__delta">δ = {step.delta}</span>}
          </div>
        )}

        <ul class="lines">
          {step.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </div>

      {step.marks && (
        <div class="panel__section">
          <h2>Marquage</h2>
          <div class="marks">
            {net.nodes.map((n) => {
              const m = step.marks![n.id]
              return (
                <div key={n.id} class={`mark ${m ? (m.sign === '+' ? 'mark--plus' : 'mark--minus') : 'mark--none'}`}>
                  <span class="mark__node">{n.label}</span>
                  <span class="mark__value">
                    {!m ? '—' : m.from === null ? '+' : `${m.sign === '+' ? '+' : '−'}${label(m.from)}`}
                  </span>
                </div>
              )
            })}
          </div>
          <p class="muted small">
            <b>+i</b> : l'arc (i, j) n'est pas saturé, on peut y ajouter du flot. <b>−i</b> : l'arc
            (j, i) porte du flot, on peut le lui retirer.{' '}
            {step.phase === 'done'
              ? 'Le marquage est allé jusqu’à épuisement sans atteindre le puits : les sommets non marqués sont ceux qu’aucune chaîne ne peut atteindre, et la frontière est la coupe minimale.'
              : 'Le marquage s’est arrêté dès que le puits a été marqué : les sommets restés sans marque n’ont simplement pas encore été examinés.'}
          </p>
        </div>
      )}

      {step.cut && (
        <div class="panel__section">
          <h2>Coupe minimale</h2>
          <div class="cut">
            <div>
              <span class="cut__tag cut__tag--s">S</span>
              {step.cut.S.map(label).join(', ') || '∅'}
            </div>
            <div>
              <span class="cut__tag cut__tag--t">T</span>
              {step.cut.T.map(label).join(', ') || '∅'}
            </div>
          </div>
          <table class="arcs-table">
            <tbody>
              {step.cut.arcs.map((id) => {
                const a = arcOf(id)
                return (
                  <tr key={id}>
                    <td>
                      {label(a.from)} → {label(a.to)}
                    </td>
                    <td class="num">{a.capacity}</td>
                  </tr>
                )
              })}
              <tr class="total">
                <td>Capacité de la coupe</td>
                <td class="num">{step.cut.capacity}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div class="panel__section">
        <h2>Flot par arc</h2>
        <table class="arcs-table">
          <tbody>
            {net.arcs.map((a) => {
              const f = step.flow[a.id] ?? 0
              const inChain = step.chain?.find((l) => l.arcId === a.id)
              return (
                <tr
                  key={a.id}
                  class={[
                    f >= a.capacity ? 'is-sat' : '',
                    inChain ? (inChain.dir === 1 ? 'is-fwd' : 'is-back') : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <td>
                    {label(a.from)} → {label(a.to)}
                  </td>
                  <td class="num">
                    {f} / {a.capacity}
                  </td>
                  <td class="bar">
                    <span style={{ width: `${(f / a.capacity) * 100}%` }} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div class="panel__section recap">
        <h2>Bilan</h2>
        <dl>
          <div>
            <dt>Chemins saturés (Bloch)</dt>
            <dd>{saitComplet ? blochSteps : <span class="unknown">?</span>}</dd>
          </div>
          <div>
            <dt>Flot complet</dt>
            <dd>{saitComplet ? props.completeFlowValue : <span class="unknown">?</span>}</dd>
          </div>
          <div>
            <dt>Chaînes améliorantes (F-F)</dt>
            <dd>{saitMaximal ? fordSteps : <span class="unknown">?</span>}</dd>
          </div>
          <div>
            <dt>Flot maximal</dt>
            <dd class="big">{saitMaximal ? props.maxFlow : <span class="unknown">?</span>}</dd>
          </div>
        </dl>
        {!saitMaximal && (
          <p class="muted small">
            Un résultat n'apparaît qu'une fois l'étape qui l'établit atteinte : tant que le
            marquage n'a pas échoué, l'algorithme ne sait pas non plus où il s'arrête.
          </p>
        )}
      </div>
    </div>
  )
}
