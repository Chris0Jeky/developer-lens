import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { flushSync } from 'react-dom'
import { formatDay, fullNumber } from '../lib/format'
import { counted, EVENT_KINDS, monthMarks, WEEKDAYS, type SystemWeek, type SystemWeeks } from '../lib/systemWeeks'
import type { Navigate } from './useRoom'

export interface PictureProps {
  model: SystemWeeks
  /** The week in view: the one under the pointer, otherwise the chosen one. */
  week: number
  onHover: (week: number | undefined) => void
  onKeep: (week: number) => void
  /** The console on the week in view. */
  consoleHref: string
  navigate: Navigate
}

/**
 * Lies over a picture whose weeks are equally wide. A mouse previews a week and a click takes it, a finger
 * chooses by tapping or by sliding sideways, and the arrow keys move one week at a time.
 */
export function WeekPicker({ children, describe, model, onHover, onKeep, onOpen, partAt, week }: Pick<PictureProps, 'model' | 'onHover' | 'onKeep' | 'week'> & {
  /** A handle on the chosen week, marked `data-grip`: a finger that starts there can move in any direction. */
  children?: ReactNode
  describe: string
  /** Where a click or the Enter key leads, if not just to choosing the week. */
  onOpen?: () => void
  /** For a picture whose weeks do not run from left to right: how far along a place in its box is, from 0 to 1, if it is on a week. */
  partAt?: (x: number, y: number) => number | undefined
}) {
  const count = model.weeks.length
  /** `at` is where the finger last was round a picture that has `partAt`, and `turned` how far it has come, past the ends too. */
  const finger = useRef<{ x: number; y: number; sliding: boolean; at?: number; turned?: number }>(undefined)
  const placeOf = (event: { clientX: number; clientY: number; currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) / Math.max(1, box.width)
    return partAt ? partAt(x, (event.clientY - box.top) / Math.max(1, box.height)) : x
  }
  const weekOf = (part: number | undefined) => (part === undefined ? undefined : Math.max(0, Math.min(count - 1, Math.floor(part * count))))
  const weekAt = (event: Parameters<typeof placeOf>[0]) => weekOf(placeOf(event))
  const keep = (chosen: number | undefined) => {
    if (chosen !== undefined) onKeep(chosen)
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return onHover(weekAt(event))
    // A pen reports its moves above the glass too.
    if (!finger.current || event.buttons === 0) return
    const aside = Math.abs(event.clientX - finger.current.x)
    // Up or down is the page scrolling, not a choice. On a round picture any way can be, so only the handle slides.
    if (!partAt && aside > 6 && aside > Math.abs(event.clientY - finger.current.y)) finger.current.sliding = true
    if (!finger.current.sliding) return
    const at = placeOf(event)
    if (!partAt || at === undefined) return keep(weekOf(at))
    const { at: before = at, turned = before } = finger.current
    // The short way round from the last place. Turning past an end adds up beyond it, so the choice stays at that end.
    const step = at - before - Math.round(at - before)
    finger.current.at = at
    finger.current.turned = turned + step
    keep(weekOf(turned + step))
  }

  return (
    <div
      className="week-picker"
      data-testid="week-picker"
      onClick={(event) => {
        const touched = finger.current !== undefined
        finger.current = undefined
        // A click without a place, as some screen readers send, chooses nothing.
        if (event.detail === 0) return
        event.currentTarget.querySelector('input')?.focus({ preventScroll: true })
        if (touched || !onOpen) return keep(weekAt(event))
        // The link leads to the week in view, which is not yet this one if the mouse never moved here.
        flushSync(() => onHover(weekAt(event)))
        onOpen()
      }}
      onPointerCancel={() => (finger.current = undefined)}
      onPointerDown={(event) => {
        const sliding = (event.target as Element).closest('[data-grip]') !== null
        finger.current = event.pointerType === 'mouse' ? undefined : { x: event.clientX, y: event.clientY, sliding, at: placeOf(event) }
      }}
      onPointerLeave={() => onHover(undefined)}
      onPointerMove={move}
    >
      {!partAt && <i aria-hidden="true" style={{ left: `${((week + 0.5) / count) * 100}%` }} />}
      {children}
      <input
        aria-label="Week"
        aria-valuetext={describe}
        max={count - 1}
        min={0}
        onChange={(event) => onKeep(Number(event.target.value))}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onOpen?.()
        }}
        step={1}
        type="range"
        value={week}
      />
    </div>
  )
}

export function MonthAxis({ model }: { model: SystemWeeks }) {
  const marks = monthMarks(model.weeks)
  return (
    <div aria-hidden="true" className="month-axis" data-crowded={marks.length > 7 || undefined}>
      {marks.map(({ week, label }) => (
        <span key={week} style={{ left: `${(week / model.weeks.length) * 100}%` }}>
          {label}
        </span>
      ))}
    </div>
  )
}

/** The numbers a picture is drawn from, one row a week. */
export function WeekTable({ columns, model, summary, week }: {
  columns: Array<{ label: string; value: (week: number) => number | undefined }>
  model: SystemWeeks
  summary: string
  week: number
}) {
  return (
    <details className="week-table">
      <summary>{summary}</summary>
      <div aria-label={summary} role="region" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Week of</th>
              {columns.map(({ label }, index) => <th key={index} scope="col">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {model.weeks.map((entry, index) => (
              <tr key={entry.week} data-now={index === week || undefined}>
                <th scope="row">{entry.label}</th>
                {columns.map(({ value }, column) => {
                  const number = value(index)
                  return <td key={column}>{number === undefined ? '' : fullNumber(number)}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export function EventCounts({ week }: { week: SystemWeek }) {
  return (
    <p className="event-counts" data-testid="event-counts">
      {EVENT_KINDS.map(({ key, many, one, tone }) => (
        <span data-none={week[key] === 0 || undefined} key={key} style={{ '--tone': tone } as CSSProperties}>
          <i aria-hidden="true" />
          {counted(week[key], one, many)}
        </span>
      ))}
    </p>
  )
}

export function WeekSteps({ count, onKeep, week }: { count: number } & Pick<PictureProps, 'onKeep' | 'week'>) {
  return (
    <div className="week-steps">
      <button aria-label="Previous week" disabled={week === 0} onClick={() => onKeep(week - 1)} type="button">
        <ChevronLeft aria-hidden="true" size={18} />
      </button>
      <button aria-label="Next week" disabled={week === count - 1} onClick={() => onKeep(week + 1)} type="button">
        <ChevronRight aria-hidden="true" size={18} />
      </button>
    </div>
  )
}

/** The seven days of a week and what each was made of. */
export function WeekDays({ week }: { week: SystemWeek }) {
  const inside = week.days.filter((day) => day !== undefined).length
  return (
    <section className="week-days" aria-label={`Days of the week of ${week.label}`}>
      <h3>
        {counted(week.activeDays, 'active day')}
        <small>
          {counted(week.total, 'signal')} in all
          {week.withoutDetail > 0 && `, ${fullNumber(week.withoutDetail)} without detail`}
          {inside < 7 && `. Only ${inside} of these 7 days ${inside === 1 ? 'is' : 'are'} inside the window`}
        </small>
      </h3>
      <ol>
        {week.days.map((day, weekday) => (
          <li data-none={!day?.signals || undefined} key={WEEKDAYS[weekday]} title={day && formatDay(day.date)}>
            <i aria-hidden="true" data-level={day?.level} />
            <span>{WEEKDAYS[weekday]}</span>
            <b>{day ? fullNumber(day.signals) : ''}</b>
            <small>{day ? day.mix.join(', ') || 'nothing seen' : 'outside the window'}</small>
          </li>
        ))}
      </ol>
    </section>
  )
}
