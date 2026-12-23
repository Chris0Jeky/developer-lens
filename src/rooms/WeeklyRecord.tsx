import { weekPercent } from '../lib/weeklyAlarm'

const RECORD_HEIGHT = 100

/** A weekly record as a line. A week without an observation breaks the line; it is not a zero. */
export function WeeklyRecord({ values }: { values: readonly (number | undefined)[] }) {
  const known = values.filter((value): value is number => value !== undefined)
  const low = Math.min(...known) - 1
  const high = Math.max(...known) + 1
  let pen = 'M'
  const path = values
    .map((value, week) => {
      if (value === undefined) {
        pen = 'M'
        return ''
      }
      const command = `${pen}${week + 0.5} ${RECORD_HEIGHT - ((value - low) / (high - low)) * RECORD_HEIGHT}`
      pen = 'L'
      return command
    })
    .join('')
  return (
    <svg
      aria-hidden="true"
      className="record__line"
      preserveAspectRatio="none"
      viewBox={`0 0 ${values.length} ${RECORD_HEIGHT}`}
    >
      <path d={path} />
    </svg>
  )
}

/** The weeks a method raised its hand, as marks along the record. */
export function AlertMarks({
  alerts,
  name,
  nameWeek = String,
  weekCount,
}: {
  alerts: readonly number[]
  name: string
  nameWeek?: (week: number) => string
  weekCount: number
}) {
  return (
    <div className="record__alerts">
      <span>{name}</span>
      <div
        aria-label={alerts.length ? `Alerts in weeks ${alerts.map((week) => nameWeek(week)).join(', ')}` : 'No alerts'}
        role="img"
      >
        {alerts.map((week) => (
          <i key={week} style={{ left: weekPercent(weekCount, week) }} />
        ))}
      </div>
    </div>
  )
}
