import { ArrowRight, CheckCircle2, FlaskConical, Layers3 } from 'lucide-react'
import type { Insight, InsightOrder } from '../../shared/types'

const STORY_STEPS: ReadonlyArray<{
  order: InsightOrder
  label: string
  code: string
  orientation: string
  Icon: typeof CheckCircle2
}> = [
  {
    order: 1,
    label: 'Observed',
    code: 'OBS',
    orientation: 'Start with what the visible signals show.',
    Icon: CheckCircle2,
  },
  {
    order: 2,
    label: 'Derived',
    code: 'DET',
    orientation: 'Follow the connection that can be reproduced.',
    Icon: Layers3,
  },
  {
    order: 3,
    label: 'Hypothesis',
    code: 'HYP',
    orientation: 'Hold the open question without turning it into intent.',
    Icon: FlaskConical,
  },
]

export function V2StoryPath({ insights }: { insights: Insight[] }) {
  const steps = STORY_STEPS.map((step) => ({
    ...step,
    insight: insights.find((insight) => insight.order === step.order),
  })).filter((step): step is typeof step & { insight: Insight } => Boolean(step.insight))

  if (steps.length === 0) return null

  return (
    <section aria-labelledby="v2-story-path-heading" className="v2-story-path">
      <div className="v2-story-path__intro">
        <span className="eyebrow">Story path</span>
        <h3 id="v2-story-path-heading">Story path: read the signal in three careful moves.</h3>
        <p>
          Move from what is visible, through a reproducible connection, to a question worth holding
          open. Confidence describes the fit of the available evidence—not a score about a person.
        </p>
        <div className="v2-story-path__legend" aria-hidden="true">
          <span><i className="v2-story-path__legend-shape v2-story-path__legend-shape--obs" /> OBS · solid square</span>
          <span><i className="v2-story-path__legend-shape v2-story-path__legend-shape--det" /> DET · double rule</span>
          <span><i className="v2-story-path__legend-shape v2-story-path__legend-shape--hyp" /> HYP · dotted diamond</span>
        </div>
      </div>
      <ol aria-label="Evidence story path" className="v2-story-path__rail">
        {steps.map(({ Icon, code, insight, label, order, orientation }, index) => (
          <li
            aria-label={[
              `${String(order).padStart(2, '0')} ${label}: ${orientation}`,
              `${insight.confidence} confidence · evidence fit.`,
              insight.caveat ? `Lens limit · ${insight.caveat}` : undefined,
            ].filter(Boolean).join(' ')}
            className={`v2-story-path__step v2-story-path__step--${order}`}
            key={order}
          >
            <div className="v2-story-path__card">
              <div className="v2-story-path__marker" aria-hidden="true">
                <span className="v2-story-path__glyph">{code}</span>
                <Icon size={16} />
                <span className="v2-story-path__index">{String(order).padStart(2, '0')}</span>
              </div>
              <div className="v2-story-path__copy">
                <div className="v2-story-path__topline">
                  <span className="v2-story-path__label">{label}</span>
                  <span className={`v2-story-path__confidence v2-story-path__confidence--${insight.confidence}`}>
                    {insight.confidence} confidence · evidence fit
                  </span>
                </div>
                <strong>{orientation}</strong>
                <span className="v2-story-path__evidence">
                  <ArrowRight size={12} aria-hidden="true" />
                  <span>Evidence headline · {insight.evidence[0]}</span>
                </span>
                {insight.caveat && (
                  <span
                    aria-hidden="true"
                    className="v2-story-path__limit"
                    data-limit={`Lens limit · ${insight.caveat}`}
                  />
                )}
              </div>
            </div>
            {index < steps.length - 1 && (
              <span className="v2-story-path__connector" aria-hidden="true">
                <i />
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
