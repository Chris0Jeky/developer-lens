import { useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, CheckCircle2, FlaskConical, Layers3 } from 'lucide-react'
import type { Insight, InsightOrder } from '../../shared/types'

const ORDER_LABELS: Record<InsightOrder, string> = {
  1: 'Observed',
  2: 'Derived',
  3: 'Hypothesis',
}

const ORDER_DEFINITIONS: Record<InsightOrder, string> = {
  1: 'Directly counted from the available sources.',
  2: 'A reproducible combination of observed fields.',
  3: 'An interpretation supported by multiple signals.',
}

const ORDER_ICONS = {
  1: CheckCircle2,
  2: Layers3,
  3: FlaskConical,
}

// Says only what the cards themselves show: this component cannot see whether collection was complete.
const EMPTY_EXPLANATIONS: Record<InsightOrder, string> = {
  1: 'No observed connection to show: none of the cards was counted directly from a source.',
  2: 'No derived connection to show: none of the cards combines observed fields.',
  3: 'No hypothesis to show: a card becomes one only when several signals support it, and here none did.',
}

export function InsightStack({ insights }: { insights: Insight[] }) {
  const [filter, setFilter] = useState<'all' | InsightOrder>('all')
  const allFilterRef = useRef<HTMLButtonElement>(null)
  const reduceMotion = useReducedMotion()
  const visible = useMemo(
    () => (filter === 'all' ? insights : insights.filter((insight) => insight.order === filter)),
    [filter, insights],
  )

  return (
    <div className="insight-stack">
      <div className="insight-taxonomy" aria-label="How to read the evidence levels">
        {([1, 2, 3] as InsightOrder[]).map((order) => {
          const Icon = ORDER_ICONS[order]
          return (
            <div className={`insight-taxonomy__item insight-taxonomy__item--${order}`} key={order}>
              <Icon size={15} aria-hidden="true" />
              <span>
                <strong>{ORDER_LABELS[order]}</strong>
                <small>{ORDER_DEFINITIONS[order]}</small>
              </span>
            </div>
          )
        })}
      </div>
      <div className="insight-toolbar">
        <div className="insight-filter" aria-label="Filter insights" role="group">
          <button
            aria-pressed={filter === 'all'}
            className={filter === 'all' ? 'is-active' : ''}
            onClick={() => setFilter('all')}
            ref={allFilterRef}
            type="button"
          >
            All connections <span>{insights.length}</span>
          </button>
          {([1, 2, 3] as InsightOrder[]).map((order) => (
            <button
              aria-pressed={filter === order}
              className={filter === order ? 'is-active' : ''}
              key={order}
              onClick={() => setFilter(order)}
              type="button"
            >
              {ORDER_LABELS[order]}{' '}
              <span>{insights.filter((insight) => insight.order === order).length}</span>
            </button>
          ))}
        </div>
        <p aria-live="polite" className="insight-result" role="status">
          Showing {visible.length} of {insights.length}
        </p>
      </div>
      {filter !== 'all' && visible.length === 0 && (
        <div className="insight-empty">
          <p>{EMPTY_EXPLANATIONS[filter]}</p>
          <button
            onClick={() => {
              setFilter('all')
              // This button unmounts with the empty state, so hand focus to the matching filter.
              allFilterRef.current?.focus()
            }}
            type="button"
          >
            Show all connections
          </button>
        </div>
      )}
      <div className="insight-grid">
        {visible.map((insight, index) => {
          const Icon = ORDER_ICONS[insight.order]
          return (
            <motion.article
              className={`insight-card insight-card--${insight.order}`}
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={reduceMotion ? { duration: 0 } : { delay: Math.min(index, 5) * 0.055 }}
              key={insight.id}
              tabIndex={0}
            >
              <div className="insight-card__meta">
                <span>
                  <Icon size={14} aria-hidden="true" /> {insight.eyebrow}
                </span>
                <span className={`confidence confidence--${insight.confidence}`}>
                  {insight.confidence} confidence
                </span>
              </div>
              <h3>{insight.title}</h3>
              <p>{insight.body}</p>
              {insight.reflectionQuestion && (
                <aside
                  aria-label="Question to carry forward"
                  className="insight-card__question"
                >
                  <span>Question to carry forward</span>
                  <p>{insight.reflectionQuestion}</p>
                </aside>
              )}
              <div className="insight-card__evidence">
                <span>Evidence trail</span>
                {insight.evidence.map((evidence) => (
                  <div key={evidence}>
                    <ArrowRight size={13} aria-hidden="true" /> {evidence}
                  </div>
                ))}
              </div>
              {insight.caveat && <p className="insight-card__caveat">Lens limit · {insight.caveat}</p>}
            </motion.article>
          )
        })}
      </div>
    </div>
  )
}
