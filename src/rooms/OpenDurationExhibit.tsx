import { useMemo, useState } from 'react'
import type { DashboardData } from '../../shared/types'
import { percentage } from '../lib/format'
import { MINIMUM_CHANGES, openDuration, stillOpenAt } from '../lib/openDuration'

const UNITS = [
  { name: 'day', perDay: 1 },
  { name: 'hour', perDay: 24 },
  { name: 'minute', perDay: 1440 },
] as const
type Unit = (typeof UNITS)[number]

function amount(value: number, unit: Unit): string {
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value)
  return `${rounded} ${unit.name}${rounded === 1 ? '' : 's'}`
}

/** The largest unit that gives at least this many of itself, so an hour never reads as 0 days. */
function unitFor(days: number, atLeast: number): Unit {
  return UNITS.find(({ perDay }) => days * perDay >= atLeast) ?? UNITS[2]
}

function duration(days: number): string {
  const unit = unitFor(days, 1)
  return amount(days * unit.perDay, unit)
}

export function OpenDurationExhibit({ data }: { data: DashboardData }) {
  const curve = useMemo(() => openDuration(data.pullRequests, data.meta.to), [data])
  // In days, so that the choice keeps its meaning when another window counts in another unit.
  const [chosen, setChosen] = useState<number>()
  const span = curve?.lastDay ?? 0
  // The slider moves in whole days, or in hours or minutes when the whole curve is that short.
  const unit = unitFor(span, 2)
  const last = Math.floor(span * unit.perDay + 1e-9)
  const at = Math.min(Math.round((chosen ?? curve?.medianDays ?? span / 2) * unit.perDay), last)
  const day = at / unit.perDay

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
              aria-label={`Time since a change was opened, in ${unit.name}s`}
              aria-valuetext={`After ${amount(at, unit)}, ${percentage(stillOpenAt(curve, day))} are still open`}
              max={last}
              min={0}
              onChange={(event) => setChosen(Number(event.target.value) / unit.perDay)}
              type="range"
              value={at}
            />
          </div>
          <div aria-hidden="true" className="survival__axis">
            <span>opened</span>
            <span>{duration(curve.lastDay)}</span>
          </div>
          <h3>
            After {amount(at, unit)}, about {percentage(stillOpenAt(curve, day))} of changes are still open.
          </h3>
          <p>
            {curve.finishedMedianDays !== undefined &&
              `Counting only finished changes, half were done by ${duration(curve.finishedMedianDays)}. `}
            {curve.medianDays === undefined
              ? 'With the open ones kept, the curve does not fall to half within the range it can show.'
              : `With the open ones kept, half are done by ${duration(curve.medianDays)}.`}
          </p>
          <p>
            Based on {curve.finished + curve.unfinished} pull requests opened in this window: {curve.finished} finished
            and {curve.unfinished} still open at its end
            {curve.longestUnfinishedDays !== undefined && `, the oldest for ${duration(curve.longestUnfinishedDays)}`}.
            {curve.undated > 0 && ` ${curve.undated} more had unusable dates and are left out.`} Finished means merged or
            closed. The curve stops when fewer than three changes are left to learn from. How long a change waits depends
            on reviewers and on each repository's process, so this is not a measure of how fast anyone works.
          </p>
        </>
      ) : (
        <p className="exhibit__closed">
          Fewer than {MINIMUM_CHANGES} pull requests with usable dates were opened in this window. A curve from so few would
          mostly show luck.
        </p>
      )}
    </section>
  )
}
