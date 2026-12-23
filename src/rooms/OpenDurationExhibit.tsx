import { useMemo, useState } from 'react'
import type { DashboardData } from '../../shared/types'
import { percentage } from '../lib/format'
import { MINIMUM_CHANGES, openDuration, stillOpenAt } from '../lib/openDuration'

function days(value: number): string {
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value)
  return `${rounded} ${rounded === 1 ? 'day' : 'days'}`
}

export function OpenDurationExhibit({ data }: { data: DashboardData }) {
  const curve = useMemo(() => openDuration(data.pullRequests, data.meta.to), [data])
  const [chosenDay, setChosenDay] = useState<number>()
  const lastDay = curve ? Math.max(1, Math.floor(curve.lastDay)) : 1
  const day = Math.min(chosenDay ?? Math.round(curve?.medianDays ?? lastDay / 2), lastDay)

  return (
    <section aria-labelledby="open-duration" className="exhibit">
      <header>
        <h2 id="open-duration">How long does a change stay open?</h2>
        <p>
          The usual answer averages the changes that finished. It leaves out the ones still waiting, which are often the
          slowest. This curve keeps them, for as long as they have been watched.
        </p>
      </header>
      {curve ? (
        <>
          <div className="survival">
            <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${curve.lastDay || 1} 1`}>
              <path
                d={`M0 0${curve.steps
                  .slice(1)
                  .map((step) => `H${step.day}V${1 - step.stillOpen}`)
                  .join('')}H${curve.lastDay}`}
              />
            </svg>
            <i aria-hidden="true" style={{ left: `${(day / (curve.lastDay || 1)) * 100}%` }} />
            <input
              aria-label="Days since a change was opened"
              aria-valuetext={`After ${days(day)}, ${percentage(stillOpenAt(curve, day))} are still open`}
              max={lastDay}
              min={0}
              onChange={(event) => setChosenDay(Number(event.target.value))}
              type="range"
              value={day}
            />
          </div>
          <div aria-hidden="true" className="survival__axis">
            <span>opened</span>
            <span>{days(curve.lastDay)}</span>
          </div>
          <h3>
            After {days(day)}, about {percentage(stillOpenAt(curve, day))} of changes are still open.
          </h3>
          <p>
            {curve.finishedMedianDays !== undefined &&
              `Counting only finished changes, the middle one took ${days(curve.finishedMedianDays)}. `}
            {curve.medianDays === undefined
              ? 'With the open ones kept, fewer than half have finished, so there is no middle to report yet.'
              : `With the open ones kept, half are finished by ${days(curve.medianDays)}.`}
          </p>
          <p>
            Based on {curve.finished + curve.unfinished} pull requests: {curve.finished} finished and {curve.unfinished}{' '}
            still open
            {curve.longestUnfinishedDays !== undefined && `, the oldest for ${days(curve.longestUnfinishedDays)}`}.
            {curve.undated > 0 && ` ${curve.undated} more had no usable closing date and are left out.`} Finished means
            merged or closed. The curve stops when fewer than three changes are left to learn from. It describes how
            these repositories handle changes, not how fast anyone works.
          </p>
        </>
      ) : (
        <p className="exhibit__closed">
          There are fewer than {MINIMUM_CHANGES} pull requests with usable dates in this window. A curve from so few would
          mostly show luck.
        </p>
      )}
    </section>
  )
}
