import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'

export type Room = 'story' | 'system' | 'lab' | 'sources'

export const SYSTEM_SECTIONS = [
  { id: 'rhythm', label: 'Rhythm' },
  { id: 'projects', label: 'Projects' },
  { id: 'signals', label: 'Signals' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'insights', label: 'Connections' },
] as const

export type SystemSection = (typeof SYSTEM_SECTIONS)[number]['id']

/** The pictures Rhythm can draw of the same weeks. The first one is where it opens. */
export const PICTURES = [
  { id: 'ridges', label: 'Ridges' },
  { id: 'console', label: 'Console' },
  { id: 'dial', label: 'Dial' },
] as const

export type Picture = (typeof PICTURES)[number]['id']

export interface Place {
  room: Room
  section: SystemSection
  picture: Picture
  /** The Monday of the week in view, when the address names one. */
  week?: string
}

const RETURNING_KEY = 'developer-lens:returning'

/** Only a private dashboard sets this, so the public page always opens on Story. */
export function rememberVisit(): void {
  try {
    window.localStorage.setItem(RETURNING_KEY, '1')
  } catch {
    // Storage can be blocked; the next visit then opens on Story again.
  }
}

function isReturning(): boolean {
  try {
    return window.localStorage.getItem(RETURNING_KEY) === '1'
  } catch {
    return false
  }
}

export type Navigate = (event: MouseEvent<HTMLAnchorElement>) => void

function isSection(value: string): value is SystemSection {
  return SYSTEM_SECTIONS.some((section) => section.id === value)
}

/** Reads the address. Links to the old one-page dashboard (`/#projects`) still land on their section. */
export function placeFromLocation(
  { search, hash }: Pick<Location, 'search' | 'hash'>,
  home: Room = 'story',
): Place {
  const query = new URLSearchParams(search)
  const view = query.get('view')
  const picture = PICTURES.find(({ id }) => id === query.get('as'))?.id ?? 'ridges'
  const week = /^\d{4}-\d{2}-\d{2}$/u.exec(query.get('week') ?? '')?.[0]
  const anchor = hash.slice(1)
  // The ledger is a place inside Projects, so its link must not leave that section.
  const section = isSection(anchor) ? anchor : anchor === 'repo-ledger' ? 'projects' : 'rhythm'
  const rest = { section, picture, week }
  if (view === 'story' || view === 'system' || view === 'lab' || view === 'sources') return { room: view, ...rest }
  if (isSection(anchor) || anchor === 'repo-ledger') return { room: 'system', ...rest }
  if (anchor === 'sources') return { room: 'sources', ...rest }
  return { room: home, ...rest }
}

export function roomHref(room: Room, section?: SystemSection, look: Partial<Pick<Place, 'picture' | 'week'>> = {}): string {
  const picture = look.picture && look.picture !== 'ridges' ? `&as=${look.picture}` : ''
  return `?view=${room}${picture}${look.week ? `&week=${look.week}` : ''}${section ? `#${section}` : ''}`
}

/** Keeps the room in the address, so back, forward, reload and a copied link all work. */
export function useRoom(): Place & { navigate: Navigate; keepWeek: (week: string) => void } {
  // Read once: a first visit must not turn into a returning one halfway through.
  const [home] = useState<Room>(() => (isReturning() ? 'system' : 'story'))
  const [place, setPlace] = useState(() => placeFromLocation(window.location, home))

  // Browsers limit how often the address may change, so a held arrow key writes only its last week.
  const owed = useRef<{ timer: number; week: string }>(undefined)
  const settle = useCallback(() => {
    if (!owed.current) return
    window.clearTimeout(owed.current.timer)
    const address = new URL(window.location.href)
    // Without a view the address opens whichever room is home, and only System has weeks.
    if (!address.searchParams.has('view')) address.searchParams.set('view', 'system')
    address.searchParams.set('week', owed.current.week)
    owed.current = undefined
    window.history.replaceState(window.history.state, '', address)
  }, [])
  const keepWeek = useCallback((week: string) => {
    setPlace((current) => ({ ...current, week }))
    window.clearTimeout(owed.current?.timer)
    owed.current = { week, timer: window.setTimeout(settle, 250) }
  }, [settle])

  useEffect(() => {
    const follow = () => {
      window.clearTimeout(owed.current?.timer)
      owed.current = undefined
      setPlace(placeFromLocation(window.location, home))
    }
    window.addEventListener('popstate', follow)
    window.addEventListener('hashchange', follow)
    return () => {
      window.clearTimeout(owed.current?.timer)
      window.removeEventListener('popstate', follow)
      window.removeEventListener('hashchange', follow)
    }
  }, [home])

  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    settle()
    const before = placeFromLocation(window.location, home)
    const target = new URL(event.currentTarget.href)
    if (target.href !== window.location.href) window.history.pushState({}, '', target)
    const after = placeFromLocation(window.location, home)
    setPlace(after)
    if (after.room !== before.room) window.scrollTo(0, 0)
  }, [home, settle])

  return { ...place, keepWeek, navigate }
}
