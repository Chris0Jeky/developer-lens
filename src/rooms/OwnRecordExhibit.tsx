import { useMemo, useState } from 'react'
import type { DashboardData } from '../../shared/types'
import { fullNumber, weekEnds } from '../lib/format'
import { alertWeeks, HISTORY, LAB_THRESHOLD, readWeeks, THRESHOLD_RANGE } from '../lib/weeklyAlarm'
import { AlertMarks, WeeklyRecord } from './WeeklyRecord'

/** Below this usual, the method is easily startled: its smallest spread is a quarter of an event. */
const FEW_EVENTS = 5

export function OwnRecordExhibit({ data }: { data: DashboardData }) {
  const [threshold, setThreshold] = useState(LAB_THRESHOLD)
  const { weekly } = data
  // The window can cut its first and last week short, so neither is a full observation.
  const values = useMemo(
    () => weekly.map(({ total }, week) => (week === 0 || week === weekly.length - 1 ? undefined : total)),
    [weekly],
  )
  const readings = useMemo(() => readWeeks(values), [values])
  const judged = readings.filter((reading) => reading !== undefined)
  const alerts = alertWeeks(readings.map((reading) => reading?.surprise), threshold)
  const sample = data.meta.mode === 'demo'
  const incomplete = !sample && data.meta.coverage.some(({ status }) => status !== 'complete')
  const quiet = judged.some(({ usual }) => usual < FEW_EVENTS)

  return (
    <section aria-labelledby="own-record" className="exhibit">
      <header>
        <h2 id="own-record">{sample ? 'Now point it at this sample' : 'Now point it at your own weeks'}</h2>
        <p>
          The same rolling median, on {sample ? 'the invented activity behind this page' : 'the activity you collected'}:
          every visible event in every repository, week by week. This time nobody planted anything, so nobody knows the
          answers.
        </p>
      </header>
      {judged.length > 0 ? (
        <div className="dial">
          <label>
            <span>
              How surprising must a week be before it speaks up? <strong>{threshold.toFixed(1)}</strong>
            </span>
            <input
              max={THRESHOLD_RANGE.max}
              min={THRESHOLD_RANGE.min}
              onChange={(event) => setThreshold(Number(event.target.value))}
              step={THRESHOLD_RANGE.step}
              type="range"
              value={threshold}
            />
          </label>
          <p aria-live="polite" className="dial__reading">
            {alerts.length === 0 ? 'Silent' : `Speaks up ${['', 'once', 'twice'][alerts.length] ?? `${alerts.length} times`}`} in the{' '}
            {judged.length} {judged.length === 1 ? 'week' : 'weeks'} it can judge.
          </p>
          <div className="dial__record">
            <WeeklyRecord values={values} />
            <AlertMarks
              alerts={alerts}
              name={`Events a week, ${weekEnds(weekly[1].week, weekly[weekly.length - 2].week).join(' to ')}`}
              nameWeek={(week) => `of ${weekly[week].label}`}
              weekCount={values.length}
            />
          </div>
          {alerts.length > 0 && (
            <ul className="dial__alerts">
              {alerts.map((week) => (
                <li key={weekly[week].week}>
                  <strong>Week of {weekly[week].label}</strong>: {fullNumber(weekly[week].total)}{' '}
                  {weekly[week].total === 1 ? 'event' : 'events'}, where about {fullNumber(Math.round(readings[week]!.usual))}{' '}
                  had been usual.
                </li>
              ))}
            </ul>
          )}
          <p>
            An alarm is a question, not a verdict: more is not better, less is not worse, and the method cannot say why. In
            the lab's trial, at {LAB_THRESHOLD}, it raised about three false alarms a year on invented records. After an
            alarm it stays silent for five weeks.
          </p>
          <p>
            It compares each week with up to {HISTORY.weeks} before it and needs {HISTORY.needed} of them, so the first weeks
            are not judged. The first and last week of the window can be cut short and are left out.
            {incomplete && ' Some sources were incomplete, so a quiet week may only mean that less was collected.'}
            {quiet && ' Where only a few events a week are usual, a small change can already look surprising.'}
          </p>
        </div>
      ) : (
        <p className="exhibit__closed">
          This needs at least {HISTORY.needed + 1} full weeks: {HISTORY.needed} to learn what is usual, and one to judge.
        </p>
      )}
    </section>
  )
}
