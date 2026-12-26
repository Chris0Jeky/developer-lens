import { useState } from 'react'
import {
  plantedAt,
  readAlerts,
  recordedAlerts,
  recordValues,
  replayAlerts,
  TRIAL_RECORDS,
  type TrialRecord,
} from '../lib/detectorReplay'
import { LAB_THRESHOLD, THRESHOLD_RANGE, weekPercent } from '../lib/weeklyAlarm'
import { AlertMarks, WeeklyRecord } from './WeeklyRecord'

type Verdict = 'work' | 'instrument' | 'nothing'

const NAMES = ['Record A', 'Record B', 'Record C'] as const

/** The button that led here is gone, so the focus moves to what replaced it. */
const focusOnMount = (node: HTMLElement | null) => node?.focus()

function plural(count: number, one: string): string {
  return `${count === 0 ? 'no' : count} ${one}${count === 1 ? '' : 's'}`
}

function whatHappened(record: TrialRecord): string {
  const planted = plantedAt(record)
  if (!planted) return 'Nothing was planted here. Every rise and dip is ordinary variation.'
  return planted.kind === 'work'
    ? `The work really changed in week ${planted.week}: the level was raised and stayed raised.`
    : `Only the instrument changed, in week ${planted.week}. The new reader counts higher. The work did not move.`
}

function yourMark(record: TrialRecord, verdict: Verdict, week: number): string {
  const planted = plantedAt(record)
  if (verdict === 'nothing') return planted ? 'You said nothing changed.' : 'You said nothing changed, and nothing did.'
  const what = verdict === 'work' ? 'the work changed' : 'the instrument changed'
  if (!planted) return `You said ${what} in week ${week}.`
  const distance = Math.abs(week - planted.week)
  return `You said ${what} in week ${week}, ${distance === 0 ? 'the very week' : `${plural(distance, 'week')} away`}.`
}

function Puzzle({ onReveal, record }: { onReveal: () => void; record: TrialRecord }) {
  const last = record.points.length - 1
  const [week, setWeek] = useState(Math.round(last / 2))
  const [verdict, setVerdict] = useState<Verdict>()
  const planted = plantedAt(record)
  const observed = record.points[week].observed
  const answer = (next: Verdict) => {
    setVerdict(next)
    onReveal()
  }
  const methods = [
    { name: 'Rolling median', alerts: recordedAlerts(record, 'baseline') },
    { name: 'Bayesian', alerts: recordedAlerts(record, 'candidate') },
  ]

  return (
    <div className="puzzle">
      <div className="record">
        <WeeklyRecord values={recordValues(record)} />
        <i aria-hidden="true" className="record__mark" style={{ left: weekPercent(record.points.length, week) }} />
        {verdict && planted && (
          <i aria-hidden="true" className="record__truth" style={{ left: weekPercent(record.points.length, planted.week) }} />
        )}
        <input
          aria-label="Week you are pointing at"
          aria-valuetext={`Week ${week}, ${observed.state === 'observed' ? `${observed.value.toFixed(1)} events` : 'not observed'}`}
          disabled={Boolean(verdict)}
          max={last}
          min={0}
          onChange={(event) => setWeek(Number(event.target.value))}
          type="range"
          value={week}
        />
      </div>
      {verdict &&
        methods.map(({ alerts, name }) => (
          <AlertMarks alerts={alerts} key={name} name={name} weekCount={record.points.length} />
        ))}

      {verdict ? (
        <div className="puzzle__answer">
          <h3 ref={focusOnMount} tabIndex={-1}>{whatHappened(record)}</h3>
          <p>{yourMark(record, verdict, week)}</p>
          <p>
            {methods
              .map(({ alerts, name }) => {
                const { caught, falseAlerts } = readAlerts(record, alerts)
                const found = planted?.kind === 'work' ? (caught ? 'caught it and raised ' : 'missed it and raised ') : 'raised '
                return `${name === 'Bayesian' ? 'The Bayesian method' : 'The rolling median'} ${found}${plural(falseAlerts, 'false alarm')}.`
              })
              .join(' ')}
          </p>
        </div>
      ) : (
        <>
          <p className="puzzle__week">
            Drag along the line to point at a week. You are at <strong>week {week}</strong>.
          </p>
          <div className="puzzle__choices">
            <button onClick={() => answer('work')} type="button">
              The work changed here
            </button>
            <button onClick={() => answer('instrument')} type="button">
              The instrument changed here
            </button>
            <button onClick={() => answer('nothing')} type="button">
              Nothing changed
            </button>
          </div>
          <details className="puzzle__log">
            <summary>Look at the collection log first</summary>
            <p>
              {planted?.kind === 'instrument'
                ? `Week ${planted.week}: the program that reads the events was replaced.`
                : 'No entries. The same program read every week.'}
            </p>
          </details>
        </>
      )}
    </div>
  )
}

function Dial({ takeFocus }: { takeFocus: boolean }) {
  const [threshold, setThreshold] = useState(LAB_THRESHOLD)
  const replays = TRIAL_RECORDS.map((record) => {
    const alerts = replayAlerts(record, 'baseline', threshold)
    return { alerts, record, ...readAlerts(record, alerts) }
  })
  const falseAlerts = replays.reduce((sum, replay) => sum + replay.falseAlerts, 0)
  const caught = replays.some((replay) => replay.caught)

  return (
    <div className="dial">
      <label>
        <span>
          How surprising must a week be before the rolling median speaks up? <strong>{threshold.toFixed(1)}</strong>
        </span>
        <input
          max={THRESHOLD_RANGE.max}
          min={THRESHOLD_RANGE.min}
          onChange={(event) => setThreshold(Number(event.target.value))}
          ref={takeFocus ? focusOnMount : undefined}
          step={THRESHOLD_RANGE.step}
          type="range"
          value={threshold}
        />
      </label>
      <p aria-live="polite" className="dial__reading">
        {caught ? 'Catches the real change' : 'Misses the real change'}, with {plural(falseAlerts, 'false alarm')} across the
        three records.
      </p>
      {replays.map(({ alerts, record }, index) => (
        <div className="dial__record" key={record.role}>
          <WeeklyRecord values={recordValues(record)} />
          <AlertMarks alerts={alerts} name={NAMES[index]} weekCount={record.points.length} />
        </div>
      ))}
      <p>
        No setting catches the change without a false alarm. And picking the best one now would prove nothing: you have
        already seen the answers. That is why the trial fixed its settings before opening its test records. The lab used{' '}
        {LAB_THRESHOLD}.
      </p>
    </div>
  )
}

export default function SpotTheChange() {
  const [current, setCurrent] = useState(0)
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set())
  const [dialOpen, setDialOpen] = useState(false)
  const allSeen = revealed.size === TRIAL_RECORDS.length

  return (
    <>
      <section aria-labelledby="spot-the-change" className="exhibit">
        <header>
          <h2 id="spot-the-change">Spot the change</h2>
          <p>
            Three invented records, 104 weeks each. In one the work really changed. In one only the measuring program
            did. In one nothing happened at all. Which is which?
          </p>
        </header>
        <div aria-label="Records" className="record-picker" role="group">
          {NAMES.map((name, index) => (
            <button aria-pressed={index === current} key={name} onClick={() => setCurrent(index)} type="button">
              {name}
              {revealed.has(index) && <> <small>answered</small></>}
            </button>
          ))}
        </div>
        {TRIAL_RECORDS.map((record, index) => (
          <div hidden={index !== current} key={record.role}>
            <Puzzle onReveal={() => setRevealed((seen) => new Set(seen).add(index))} record={record} />
          </div>
        ))}
      </section>

      <section aria-labelledby="the-dial" className="exhibit">
        <header>
          <h2 id="the-dial">Turn the dial</h2>
          <p>Every detector has a setting for how easily it is startled. Try to find the perfect one.</p>
        </header>
        {allSeen || dialOpen ? (
          <Dial takeFocus={dialOpen} />
        ) : (
          <p className="exhibit__closed">
            This opens once you have answered all three records, because it gives them away.{' '}
            <button className="quiet-button" onClick={() => setDialOpen(true)} type="button">
              Open it anyway
            </button>
          </p>
        )}
      </section>
    </>
  )
}
