import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import type { DashboardData } from '../../shared/types'
import { readWeeks } from '../lib/systemWeeks'
import { SystemRoom } from './SystemRoom'
import { useRoom } from './useRoom'

const data = analyzeDataset(createDemoDataset('6m'))
const { weeks, repositories = [], busiest } = readWeeks(data)

function Page({ shown = data }: { shown?: DashboardData }) {
  const { keepWeek, navigate, picture, section, week } = useRoom()
  return <SystemRoom data={shown} keepWeek={keepWeek} navigate={navigate} picture={picture} publicShowcase section={section} week={week} />
}

const open = (search: string, shown?: DashboardData) => {
  window.history.replaceState(null, '', `/${search}`)
  return render(<Page shown={shown} />)
}
const current = () => within(screen.getByRole('navigation', { name: 'Rhythm views' })).getByRole('link', { current: true })
const slider = () => screen.getByRole('slider', { name: 'Week' })
/** The middle of a week, on a picture as wide as the mocked box below. */
const at = (week: number) => ({ clientX: ((week + 0.5) / weeks.length) * 1000 })

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 400))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

it('opens on the ridges at the busiest week, and falls back there from an address it cannot follow', () => {
  open('?view=system&as=nonsense&week=1999-01-04')
  expect(current()).toHaveTextContent('Ridges')
  expect(slider()).toHaveValue(String(busiest))
  expect(screen.getByText(`Week of ${weeks[busiest].label}`)).toBeInTheDocument()
})

it('opens the console on the week chosen on a ridge, and Back returns to the ridges', async () => {
  open('?view=system')
  const picker = screen.getByTestId('week-picker')
  fireEvent.pointerMove(picker, { ...at(3), pointerType: 'mouse' })
  // Passing over a week shows it without choosing it.
  expect(screen.getByText(`Week of ${weeks[3].label}`)).toBeInTheDocument()
  expect(window.location.search).toBe('?view=system')

  fireEvent.click(picker, at(3))
  expect(window.location.search).toBe(`?view=system&as=console&week=${weeks[3].week}`)
  expect(current()).toHaveTextContent('Console')
  expect(slider()).toHaveValue('3')
  // The arrow keys go on from there.
  expect(slider()).toHaveFocus()

  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
})

it('lets a finger choose a week on the ridges before anything opens', async () => {
  open('?view=system')
  const picker = screen.getByTestId('week-picker')
  fireEvent.pointerDown(picker, { ...at(5), pointerType: 'touch' })
  fireEvent.click(picker, at(5))
  expect(current()).toHaveTextContent('Ridges')
  expect(slider()).toHaveValue('5')
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(current()).toHaveTextContent('Console')
  expect(slider()).toHaveValue('5')
})

it('brings one repository forward and reads its exact number for the week', async () => {
  const chosen = repositories.find(({ weights }) => weights[4] > 0) ?? repositories[0]
  open(`?view=system&week=${weeks[4].week}`)
  const name = screen.getByRole('button', { name: new RegExp(chosen.name, 'u') })
  await userEvent.click(name)
  expect(name).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByTestId('ridges-reading')).toHaveTextContent(new RegExp(`^${chosen.name} ${chosen.weights[4]}$`, 'u'))
})

it('moves the console one week at a time and keeps the week in the address, without a new history entry', async () => {
  open(`?view=system&as=console&week=${weeks[2].week}`)
  const entries = window.history.length
  const reading = screen.getByTestId('console-reading')
  fireEvent.change(slider(), { target: { value: '3' } })
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
  expect(slider()).toHaveValue('4')
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining(`Week of ${weeks[4].label}: ${weeks[4].commits} commit`))
  expect(reading).toHaveTextContent(`${weeks[4].commits} commit`)
  await waitFor(() => expect(window.location.search).toBe(`?view=system&as=console&week=${weeks[4].week}`))
  expect(window.history.length).toBe(entries)
})

it('keeps the week when the view changes before the address has caught up', async () => {
  open('?view=system&as=console')
  fireEvent.change(slider(), { target: { value: '6' } })
  await userEvent.click(screen.getByRole('link', { name: 'Ridges' }))
  expect(current()).toHaveTextContent('Ridges')
  expect(slider()).toHaveValue('6')
  expect(new URLSearchParams(window.location.search).get('week')).toBe(weeks[6].week)
})

it('draws one event equally tall in every row of the console', () => {
  open('?view=system&as=console')
  const most = Math.max(...weeks.flatMap(({ commits, pullRequests, reviews, issues }) => [commits, pullRequests, reviews, issues]))
  expect(document.querySelector<HTMLElement>('.console')?.style.getPropertyValue('--most')).toBe(String(most))
  const lanes = [...document.querySelectorAll('.lane:not(.lane--days)')]
  const drawn = lanes.map((lane) => [...lane.querySelectorAll('i')].map((bar) => Number(bar.style.getPropertyValue('--count'))))
  expect(drawn).toEqual([
    weeks.map(({ commits }) => commits),
    weeks.map(({ pullRequests }) => pullRequests),
    weeks.map(({ reviews }) => reviews),
    weeks.map(({ issues }) => issues),
  ])
})

it('says which days of a partial week lie outside the window', () => {
  const last = weeks.findIndex(({ days }) => days.includes(undefined))
  open(`?view=system&as=console&week=${weeks[last].week}`)
  const inside = weeks[last].days.filter(Boolean).length
  expect(screen.getByRole('region', { name: `Days of the week of ${weeks[last].label}` })).toHaveTextContent(`Only ${inside} of these 7 days`)
  expect(screen.getAllByText('outside the window')).toHaveLength(7 - inside)
})

it('keeps the totals, how they are counted, the strongest month and the longest run in both views', () => {
  for (const search of ['?view=system', '?view=system&as=console']) {
    const { unmount } = open(search)
    expect(screen.getByLabelText('Headline development statistics')).toHaveTextContent('merged pull requests')
    expect(screen.getByText('How these are counted')).toBeInTheDocument()
    expect(screen.getByText('Strongest month:', { exact: false })).toHaveTextContent(data.summary.strongestMonth?.month ?? '')
    expect(screen.getByText('Longest run:', { exact: false })).toHaveTextContent(String(data.summary.longestStreak))
    expect(within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true })).toHaveLength(weeks.length + 1)
    unmount()
  }
})

it('says why there are no ridges in an older file, and still opens the console', async () => {
  open('?view=system', { ...data, repositories: data.repositories.map((repository) => ({ ...repository, weeklyAttention: undefined })) })
  expect(screen.getByText(/so there are no ridges to draw/u)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(slider()).toHaveValue(String(busiest))
})
