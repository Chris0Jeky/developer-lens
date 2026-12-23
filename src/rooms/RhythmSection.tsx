import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DashboardData } from '../../shared/types'
import { readWeeks } from '../lib/systemWeeks'
import './rhythm.css'
import { PICTURES, roomHref, type Navigate, type Picture } from './useRoom'
import { WeekConsole } from './WeekConsole'
import { WeekDial } from './WeekDial'
import { WeekRidges } from './WeekRidges'

const INTRODUCTIONS: Record<Picture, string> = {
  ridges: 'Each ridge is one repository, higher where more happened that week. Choose a week to open it.',
  console: 'Every week on one axis, and one event is equally tall in every row. Choose a week to see its days and repositories.',
  dial: 'Every day of the window, clockwise from the top. The longer a line, the more was seen that day.',
}

/** Shows a week's name and its bars, unless they are in sight already: the week may have been chosen far down the page. */
function showWeek(section: HTMLElement) {
  const from = section.querySelector('.console__reading')?.getBoundingClientRect()
  const to = section.querySelector('.lane--days')?.getBoundingClientRect()
  if (!from || !to) return
  // The header and the tabs stay at the top of the screen, and on a phone the rooms at the bottom.
  const tabs = document.querySelector<HTMLElement>('.section-tabs')
  const top = tabs ? (Number.parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight + 12 : 0
  if (from.top >= top && to.top <= window.innerHeight - 70) return
  window.scrollTo({ top: window.scrollY + from.top - top, behavior: 'instant' })
}

const VIEWS = { ridges: WeekRidges, console: WeekConsole, dial: WeekDial }

export function RhythmSection({ data, keepWeek, navigate, picture, week: address }: {
  data: DashboardData
  keepWeek: (week: string) => void
  navigate: Navigate
  picture: Picture
  week?: string
}) {
  const model = useMemo(() => readWeeks(data), [data])
  // A preview belongs to the place it was made in: Back must show the week of the address, not the one under the mouse.
  const place = `${picture} ${address ?? ''}`
  const [preview, setPreview] = useState<{ place: string; week: number }>()
  const hovered = preview?.place === place ? preview.week : undefined
  const setHovered = (week?: number) => setPreview(week === undefined ? undefined : { place, week })
  const named = model.weeks.findIndex((entry) => entry.week === address)
  const kept = named < 0 ? model.busiest : named
  const week = hovered !== undefined && hovered < model.weeks.length ? hovered : kept
  const { longestStreak, strongestMonth } = data.summary

  const section = useRef<HTMLElement>(null)
  const drawn = useRef(picture)
  const opened = useRef(false)
  // Before the screen is drawn, so the page does not show one place and then another.
  useLayoutEffect(() => {
    if (drawn.current === picture) return
    drawn.current = picture
    if (opened.current && section.current) showWeek(section.current)
    opened.current = false
    // The link that opened this picture went away with the last one, and took the focus with it.
    // A click on the picture leaves it on the page around it. Either way the arrow keys should go on from here.
    if (document.activeElement?.contains(section.current)) {
      section.current?.querySelector<HTMLElement>('input[type="range"]')?.focus({ preventScroll: true })
    }
  }, [picture])

  if (model.weeks.length === 0) {
    return (
      <section className="section-block" id="rhythm">
        <h2>The topography of your attention</h2>
        <p>No week of this window has been collected yet.</p>
      </section>
    )
  }

  const View = VIEWS[picture]
  return (
    <section className="section-block rhythm" id="rhythm" ref={section}>
      <header className="rhythm__head">
        <h2>The topography of your attention</h2>
        <nav aria-label="Rhythm views" className="view-switch">
          {PICTURES.map(({ id, label }) => (
            <a
              aria-current={picture === id ? 'true' : undefined}
              href={roomHref('system', 'rhythm', { picture: id, week: address })}
              key={id}
              onClick={(event) => {
                setHovered(undefined)
                navigate(event)
              }}
            >
              {label}
            </a>
          ))}
        </nav>
        <p>{INTRODUCTIONS[picture]}</p>
      </header>
      <View
        consoleHref={roomHref('system', 'rhythm', { picture: 'console', week: model.weeks[week].week })}
        key={picture}
        model={model}
        navigate={(event) => {
          setHovered(undefined)
          navigate(event)
          // Not for a click that opens a new tab. Back puts the page where it was by itself.
          opened.current = event.defaultPrevented
        }}
        onHover={setHovered}
        onKeep={(next) => {
          setHovered(undefined)
          keepWeek(model.weeks[next].week)
        }}
        week={week}
      />
      <p className="rhythm__facts">
        <span>Strongest month: <strong>{strongestMonth?.month ?? 'not enough data'}</strong></span>
        <span>Longest run: <strong>{longestStreak} {longestStreak === 1 ? 'day' : 'days'}</strong></span>
      </p>
    </section>
  )
}
