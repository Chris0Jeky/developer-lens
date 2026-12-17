import { useId } from 'react'
import type { ComparisonResult, ResidualSegment } from '../../shared/comparison.js'
import type { MetricResult } from '../../shared/metrics.js'
import {
  secondsToDayLabel,
  type IntegrationShapePresentation,
} from '../../shared/integrationShape'

const SECONDS_PER_DAY = 86_400
const DAY_MS = 86_400_000

interface Quantile {
  readonly quantile: number
  readonly baseline: number
  readonly current: number
  readonly delta: number
}

function quantileLabel(quantile: number): string {
  if (quantile === 0.5) return 'p50'
  if (quantile === 0.75) return 'p75'
  if (quantile === 0.9) return 'p90'
  return `p${Math.round(quantile * 100)}`
}

function headlineQuantiles(comparison: ComparisonResult): readonly Quantile[] {
  if (comparison.outcome === 'INCOMPARABLE' || comparison.value.kind !== 'quantile_delta') return []
  return comparison.value.quantiles
}

function fractionLabel(comparison: ComparisonResult): string {
  return comparison.matchedFraction === null
    ? '—'
    : `${Math.round(comparison.matchedFraction * 1000) / 10}%`
}

/** Decorative dumbbell chart: hollow blue baseline → filled aqua current per quantile. */
function DumbbellChart({ quantiles }: { quantiles: readonly Quantile[] }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const lineId = `atlas-dumbbell-line-${gradientId}`
  const areaId = `atlas-dumbbell-area-${gradientId}`
  const maxSeconds = Math.max(
    ...quantiles.flatMap((entry) => [entry.baseline, entry.current]),
    1,
  )
  const maxDays = Math.ceil((maxSeconds / SECONDS_PER_DAY) * 1.12)
  const scaleMax = Math.max(1, maxDays) * SECONDS_PER_DAY
  const left = 74
  const right = 520
  const xFor = (seconds: number) => left + (Math.max(0, seconds) / scaleMax) * (right - left)
  const rowHeight = 58
  const rows = quantiles.map((entry, index) => ({ ...entry, y: 38 + index * rowHeight }))
  const bottom = 38 + Math.max(0, rows.length - 1) * rowHeight + 24
  const maxDaysLabel = scaleMax / SECONDS_PER_DAY
  const ticks = [0, 0.5, 1].map((ratio) => ({
    x: left + ratio * (right - left),
    label: ratio === 0 ? '0 d' : `${(maxDaysLabel * ratio).toFixed(1)} d`,
  }))

  return (
    <svg
      aria-hidden="true"
      className="atlas-dumbbell__svg"
      focusable="false"
      viewBox={`0 0 560 ${bottom + 26}`}
    >
      <defs>
        <linearGradient id={lineId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6dd5ff" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#b89bff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#58e6be" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={areaId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6dd5ff" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#58e6be" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => (
        <g key={tick.label}>
          <line
            className="atlas-dumbbell__grid"
            x1={tick.x}
            x2={tick.x}
            y1="14"
            y2={bottom}
          />
          <text
            className="atlas-dumbbell__tick"
            textAnchor={tick.x === left ? 'start' : tick.x === right ? 'end' : 'middle'}
            x={tick.x}
            y={bottom + 18}
          >
            {tick.label}
          </text>
        </g>
      ))}
      {rows.map((entry) => {
        const baselineX = xFor(entry.baseline)
        const currentX = xFor(entry.current)
        const low = Math.min(baselineX, currentX)
        const high = Math.max(baselineX, currentX)
        return (
          <g key={entry.quantile}>
            <rect
              className="atlas-dumbbell__lane"
              x={left}
              y={entry.y - 13}
              width={right - left}
              height="26"
              rx="13"
            />
            <rect
              x={low}
              y={entry.y - 4}
              width={Math.max(high - low, 2)}
              height="8"
              rx="4"
              fill={`url(#${areaId})`}
            />
            <line
              x1={baselineX}
              x2={currentX}
              y1={entry.y}
              y2={entry.y}
              stroke={`url(#${lineId})`}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <text
              className="atlas-dumbbell__label"
              x="14"
              y={entry.y + 4}
            >
              {quantileLabel(entry.quantile)}
            </text>
            <circle
              className="atlas-dumbbell__dot atlas-dumbbell__dot--baseline"
              cx={baselineX}
              cy={entry.y}
              r="5.6"
            />
            <circle
              className="atlas-dumbbell__dot atlas-dumbbell__dot--current"
              cx={currentX}
              cy={entry.y}
              r="5.6"
            />
            <text
              className="atlas-dumbbell__delta"
              textAnchor="middle"
              x={(baselineX + currentX) / 2}
              y={entry.y - 16}
            >
              {secondsToDayLabel(entry.delta)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function DumbbellLegend() {
  return (
    <div aria-hidden="true" className="atlas-dumbbell__legend">
      <span><i className="atlas-dumbbell__key atlas-dumbbell__key--baseline" /> Baseline window</span>
      <span><i className="atlas-dumbbell__key atlas-dumbbell__key--current" /> Current window</span>
      <span><i className="atlas-dumbbell__key atlas-dumbbell__key--delta" /> Difference</span>
    </div>
  )
}

/** Visual supplement above the canonical quantile table. */
export function QuantileDumbbell({ comparison }: { comparison: ComparisonResult }) {
  const quantiles = headlineQuantiles(comparison)
  if (quantiles.length === 0) return null
  return (
    <figure aria-hidden="true" className="atlas-figure atlas-dumbbell">
      <DumbbellChart quantiles={quantiles} />
      <DumbbellLegend />
    </figure>
  )
}

/** Hero summary of the deterministic finding: KPI strip + dumbbell chart. */
export function FindingAtAGlance({ presentation }: { presentation: IntegrationShapePresentation }) {
  const { current, finding, headline } = presentation
  const quantiles = headlineQuantiles(headline)
  const tail = quantiles.at(-1)
  const merged = current.value.kind === 'quantiles' ? current.value.sampleSize : 0
  const excluded = current.counts.excluded.reduce((sum, entry) => sum + entry.count, 0)
  const checks = finding.robustness.checks.length

  return (
    <section aria-label="Finding at a glance" className="atlas-glance" data-testid="atlas-glance">
      <div className="atlas-glance__intro">
        <span className="atlas-glance__kicker">At a glance</span>
        <p>
          Two matched 28-day windows · deterministic reading · every figure below resolves in the
          stages and the evidence drawer.
        </p>
      </div>
      <div className="atlas-glance__kpis">
        <div className="atlas-glance__kpi atlas-glance__kpi--aqua">
          <span>Matched fraction</span>
          <strong>{fractionLabel(headline)}</strong>
          <small>{headline.outcome} comparison</small>
        </div>
        <div className="atlas-glance__kpi atlas-glance__kpi--violet">
          <span>{tail ? `${quantileLabel(tail.quantile)} tail Δ` : 'Tail Δ'}</span>
          <strong>{tail ? secondsToDayLabel(tail.delta) : '—'}</strong>
          <small>current minus baseline</small>
        </div>
        <div className="atlas-glance__kpi atlas-glance__kpi--blue">
          <span>Merged in sample</span>
          <strong>{merged}</strong>
          <small>of {current.counts.eligible} eligible units</small>
        </div>
        <div className="atlas-glance__kpi atlas-glance__kpi--gold">
          <span>Right-censored</span>
          <strong>{current.counts.censored}</strong>
          <small>
            still open at boundary{excluded > 0 ? ` · ${excluded} excluded` : ''}
          </small>
        </div>
      </div>
      <div className="atlas-glance__lower">
        <figure aria-hidden="true" className="atlas-figure atlas-glance__chart">
          {quantiles.length > 0 ? (
            <DumbbellChart quantiles={quantiles} />
          ) : (
            <p className="atlas-figure__empty">No quantile comparison is available for this outcome.</p>
          )}
          {quantiles.length > 0 && <DumbbellLegend />}
        </figure>
        <div className="atlas-glance__status">
          <span className="atlas-glance__kicker">Robustness</span>
          <span
            className="atlas-robustness-pill"
            data-status={finding.robustness.status}
          >
            {finding.robustness.status}
          </span>
          <p>
            {checks === 0
              ? 'No sensitivity checks were recorded for this reading.'
              : `${checks} sensitivity ${checks === 1 ? 'check' : 'checks'} recorded. The censoring-aware variant is shown in the Sensitivity stage.`}
          </p>
          <span className="atlas-glance__window">
            Matched 28-day windows · scope surrogate retained at the finding boundary
          </span>
        </div>
      </div>
    </section>
  )
}

/** Stacked cohort bar: merged · right-censored · competing closure, plus excluded tally. */
export function CohortBar({ current }: { current: MetricResult }) {
  const eligible = current.counts.eligible
  const merged = current.value.kind === 'quantiles' ? current.value.sampleSize : 0
  const censored = current.counts.censored
  const competing = Math.max(0, eligible - merged - censored)
  const excluded = current.counts.excluded.reduce((sum, entry) => sum + entry.count, 0)
  const pct = (count: number) => (eligible > 0 ? `${(count / eligible) * 100}%` : '0%')

  return (
    <div aria-hidden="true" className="atlas-cohort">
      <div className="atlas-cohort__bar">
        {eligible > 0 ? (
          <>
            <span
              className="atlas-cohort__seg atlas-cohort__seg--merged"
              style={{ width: pct(merged) }}
            />
            <span
              className="atlas-cohort__seg atlas-cohort__seg--censored"
              style={{ width: pct(censored) }}
            />
            <span
              className="atlas-cohort__seg atlas-cohort__seg--competing"
              style={{ width: pct(competing) }}
            />
          </>
        ) : (
          <span className="atlas-cohort__empty">No eligible units in this window</span>
        )}
      </div>
      <div className="atlas-cohort__legend">
        <span><i className="atlas-cohort__key atlas-cohort__key--merged" /> Merged {merged}</span>
        <span><i className="atlas-cohort__key atlas-cohort__key--censored" /> Right-censored {censored}</span>
        <span><i className="atlas-cohort__key atlas-cohort__key--competing" /> Competing closure {competing}</span>
        {excluded > 0 && (
          <span className="atlas-cohort__excluded">
            <i className="atlas-cohort__key atlas-cohort__key--excluded" /> Excluded with typed reason{' '}
            {excluded}
          </span>
        )}
      </div>
    </div>
  )
}

/** Small matched-fraction meter inside the outcome table cell. */
export function FractionMeter({ comparison }: { comparison: ComparisonResult }) {
  const fraction = comparison.matchedFraction
  const width = fraction === null ? '0%' : `${Math.max(0, Math.min(1, fraction)) * 100}%`
  return (
    <span className="atlas-fraction">
      <span aria-hidden="true" className="atlas-fraction__track">
        <i
          className="atlas-fraction__fill"
          data-outcome={comparison.outcome}
          style={{ width }}
        />
      </span>
      <span>{fractionLabel(comparison)}</span>
    </span>
  )
}

/** Decorative 28-day window strip marking unmatched residual stretches. */
export function ResidualStrip({ residual }: { residual: readonly ResidualSegment[] }) {
  if (residual.length === 0) return null
  const span = Math.max(
    28 * DAY_MS,
    ...residual.map((segment) => segment.endOffsetMs),
  )
  return (
    <div aria-hidden="true" className="atlas-residual-strip">
      <span className="atlas-residual-strip__matched" />
      {residual.map((segment, index) => (
        <span
          className="atlas-residual-strip__unmatched"
          key={`${segment.startOffsetMs}:${segment.endOffsetMs}:${index}`}
          style={{
            left: `${(segment.startOffsetMs / span) * 100}%`,
            width: `${Math.max(1, ((segment.endOffsetMs - segment.startOffsetMs) / span) * 100)}%`,
          }}
        />
      ))}
      <span className="atlas-residual-strip__labels">
        <i>matched days</i>
        <i>unmatched residual</i>
      </span>
    </div>
  )
}

/** Diverging paired bars for headline vs censoring-aware sensitivity deltas. */
export function SensitivityBars({ presentation }: { presentation: IntegrationShapePresentation }) {
  const headline = presentation.headline
  const headlineDeltas = headlineQuantiles(headline)
  const rows = presentation.sensitivity.quantiles.map((entry, index) => {
    const headlineDelta =
      headline.outcome !== 'INCOMPARABLE' && headline.value.kind === 'quantile_delta'
        ? headline.value.quantiles[index]?.delta ?? 0
        : 0
    return { ...entry, headlineDelta }
  })
  if (rows.length === 0) return null
  const maxAbs = Math.max(
    ...rows.flatMap((row) => [Math.abs(row.headlineDelta), Math.abs(row.delta)]),
    1,
  )
  const widthFor = (value: number) => `${(Math.abs(value) / maxAbs) * 50}%`
  const sideClass = (value: number) => (value < 0 ? 'is-negative' : value > 0 ? 'is-positive' : 'is-zero')

  return (
    <div aria-hidden="true" className="atlas-sensitivity-visual">
      <div className="atlas-sensitivity-visual__legend">
        <span><i className="atlas-sensitivity-visual__key atlas-sensitivity-visual__key--headline" /> Headline Δ</span>
        <span><i className="atlas-sensitivity-visual__key atlas-sensitivity-visual__key--sensitivity" /> Sensitivity Δ</span>
        <span><i className="atlas-sensitivity-visual__key atlas-sensitivity-visual__key--reversed" /> Reversed sign</span>
      </div>
      {rows.map((row) => {
        const reversed =
          Math.sign(row.delta) !== Math.sign(row.headlineDelta) &&
          row.delta !== 0 &&
          row.headlineDelta !== 0
        return (
          <div className="atlas-sensitivity-visual__row" key={row.quantile}>
            <span className="atlas-sensitivity-visual__label">{quantileLabel(row.quantile)}</span>
            <div className="atlas-sensitivity-visual__track">
              <span className="atlas-sensitivity-visual__axis" />
              <span
                className={`atlas-sensitivity-visual__bar atlas-sensitivity-visual__bar--headline ${sideClass(row.headlineDelta)}`}
                style={{ width: widthFor(row.headlineDelta) }}
              />
              <span
                className={`atlas-sensitivity-visual__bar atlas-sensitivity-visual__bar--sensitivity ${sideClass(row.delta)}${reversed ? ' is-reversed' : ''}`}
                style={{ width: widthFor(row.delta) }}
              />
            </div>
            <span className="atlas-sensitivity-visual__values">
              {secondsToDayLabel(row.headlineDelta)} → {secondsToDayLabel(row.delta)}
            </span>
          </div>
        )
      })}
      {headlineDeltas.length === 0 && (
        <p className="atlas-figure__empty">Headline deltas are withheld for this outcome.</p>
      )}
    </div>
  )
}
