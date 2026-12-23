import { useRef, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { fullNumber } from '../lib/format'
import { monthMarks, type SystemWeeks } from '../lib/systemWeeks'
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
 * chooses by tapping or sliding, and the arrow keys move one week at a time.
 */
export function WeekPicker({ describe, model, onHover, onKeep, onOpen, week }: Pick<PictureProps, 'model' | 'onHover' | 'onKeep' | 'week'> & {
  describe: string
  /** Where a click or the Enter key leads, if not just to choosing the week. */
  onOpen?: () => void
}) {
  const count = model.weeks.length
  const finger = useRef<{ x: number; y: number; sliding: boolean }>(undefined)
  const weekAt = (event: { clientX: number; currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / Math.max(1, box.width)) * count)))
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return onHover(weekAt(event))
    // A pen reports its moves above the glass too.
    if (!finger.current || event.buttons === 0) return
    const aside = Math.abs(event.clientX - finger.current.x)
    // Up or down is the page scrolling, not a choice.
    if (aside > 6 && aside > Math.abs(event.clientY - finger.current.y)) finger.current.sliding = true
    if (finger.current.sliding) onKeep(weekAt(event))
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
        if (touched || !onOpen) return onKeep(weekAt(event))
        // The link leads to the week in view, which is not yet this one if the mouse never moved here.
        flushSync(() => onHover(weekAt(event)))
        onOpen()
      }}
      onPointerCancel={() => (finger.current = undefined)}
      onPointerDown={(event) => {
        finger.current = event.pointerType === 'mouse' ? undefined : { x: event.clientX, y: event.clientY, sliding: false }
      }}
      onPointerLeave={() => onHover(undefined)}
      onPointerMove={move}
    >
      <i aria-hidden="true" style={{ left: `${((week + 0.5) / count) * 100}%` }} />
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
  columns: Array<{ label: string; value: (week: number) => number }>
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
                {columns.map(({ value }, column) => <td key={column}>{fullNumber(value(index))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
