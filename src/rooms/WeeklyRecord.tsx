import type { TrialRecord } from '../lib/detectorReplay'

export const RECORD_HEIGHT = 100

/** One invented record as a line. A week without an observation breaks the line; it is not a zero. */
export function WeeklyRecord({ record }: { record: TrialRecord }) {
  const values = record.points.flatMap(({ observed }) => (observed.state === 'observed' ? [observed.value] : []))
  const low = Math.min(...values) - 1
  const high = Math.max(...values) + 1
  let pen = 'M'
  const path = record.points
    .map(({ observed }, week) => {
      if (observed.state !== 'observed') {
        pen = 'M'
        return ''
      }
      const command = `${pen}${week + 0.5} ${RECORD_HEIGHT - ((observed.value - low) / (high - low)) * RECORD_HEIGHT}`
      pen = 'L'
      return command
    })
    .join('')
  return (
    <svg
      aria-hidden="true"
      className="record__line"
      preserveAspectRatio="none"
      viewBox={`0 0 ${record.points.length} ${RECORD_HEIGHT}`}
    >
      <path d={path} />
    </svg>
  )
}

export function weekPercent(record: TrialRecord, week: number): string {
  return `${((week + 0.5) / record.points.length) * 100}%`
}

/** The weeks a method raised its hand, as marks along the record. */
export function AlertMarks({ alerts, name, record }: { alerts: readonly number[]; name: string; record: TrialRecord }) {
  return (
    <div className="record__alerts">
      <span>{name}</span>
      <div aria-label={alerts.length ? `Alerts in weeks ${alerts.join(', ')}` : 'No alerts'} role="img">
        {alerts.map((week) => (
          <i key={week} style={{ left: weekPercent(record, week) }} />
        ))}
      </div>
    </div>
  )
}
