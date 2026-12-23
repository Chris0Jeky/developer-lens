import { useCallback, useEffect, useState, type MouseEvent } from 'react'

export type Room = 'story' | 'system' | 'lab' | 'sources'

export const SYSTEM_SECTIONS = [
  { id: 'rhythm', label: 'Rhythm' },
  { id: 'projects', label: 'Projects' },
  { id: 'signals', label: 'Signals' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'insights', label: 'Connections' },
] as const

export type SystemSection = (typeof SYSTEM_SECTIONS)[number]['id']

export interface Place {
  room: Room
  section: SystemSection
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
  const view = new URLSearchParams(search).get('view')
  const anchor = hash.slice(1)
  // The ledger is a place inside Projects, so its link must not leave that section.
  const section = isSection(anchor) ? anchor : anchor === 'repo-ledger' ? 'projects' : 'rhythm'
  if (view === 'story' || view === 'system' || view === 'lab' || view === 'sources') return { room: view, section }
  if (isSection(anchor) || anchor === 'repo-ledger') return { room: 'system', section }
  if (anchor === 'sources') return { room: 'sources', section }
  return { room: home, section }
}

export function roomHref(room: Room, section?: SystemSection): string {
  return `?view=${room}${section ? `#${section}` : ''}`
}

/** Keeps the room in the address, so back, forward, reload and a copied link all work. */
export function useRoom(): Place & { navigate: Navigate } {
  // Read once: a first visit must not turn into a returning one halfway through.
  const [home] = useState<Room>(() => (isReturning() ? 'system' : 'story'))
  const [place, setPlace] = useState(() => placeFromLocation(window.location, home))

  useEffect(() => {
    const follow = () => setPlace(placeFromLocation(window.location, home))
    window.addEventListener('popstate', follow)
    window.addEventListener('hashchange', follow)
    return () => {
      window.removeEventListener('popstate', follow)
      window.removeEventListener('hashchange', follow)
    }
  }, [home])

  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const before = placeFromLocation(window.location, home)
    const target = new URL(event.currentTarget.href)
    if (target.href !== window.location.href) window.history.pushState({}, '', target)
    const after = placeFromLocation(window.location, home)
    setPlace(after)
    if (after.room !== before.room) window.scrollTo(0, 0)
  }, [home])

  return { ...place, navigate }
}
