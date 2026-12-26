import { readdirSync, readFileSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import type { DashboardData } from '../../shared/types'
import { dialAngle, dialPart, dialPoint, readWeeks } from '../lib/systemWeeks'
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
const at = (week: number) => ({ clientX: ((week + 0.5) / weeks.length) * 1000, detail: 1 })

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

  // The click counts where it lands, even if no move announced it.
  fireEvent.click(picker, at(8))
  expect(window.location.search).toBe(`?view=system&as=console&week=${weeks[8].week}`)
  expect(current()).toHaveTextContent('Console')
  expect(slider()).toHaveValue('8')
  // The arrow keys go on from there.
  expect(slider()).toHaveFocus()

  // Back shows the week of the address, not the one the mouse still rests on.
  fireEvent.pointerMove(screen.getByTestId('week-picker'), { ...at(1), pointerType: 'mouse' })
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
  expect(slider()).toHaveValue(String(busiest))
})

it('reads the mark of a private repository apart from its name', () => {
  open('?view=system')
  const { name } = repositories.find(({ isPrivate }) => isPrivate)!
  expect(screen.getByRole('button', { name: `Private ${name}` })).toBeInTheDocument()
})

it('opens the console from the keyboard', () => {
  open('?view=system')
  fireEvent.change(slider(), { target: { value: '2' } })
  fireEvent.keyDown(slider(), { key: 'Enter' })
  expect(current()).toHaveTextContent('Console')
  expect(slider()).toHaveValue('2')
})

it('shows the week it opened in the console, and leaves the page alone when only the view is switched', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  // The reader is far down: every place in the console is above the screen.
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(0, -300, 1000, 400))
  open('?view=system')
  fireEvent.click(screen.getByRole('link', { name: 'Open in the console' }), { ctrlKey: true })
  await userEvent.click(screen.getByRole('link', { name: 'Console' }))
  expect(scroll).not.toHaveBeenCalled()
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(scroll).toHaveBeenCalledExactlyOnceWith({ top: -312, behavior: 'instant' })
  expect(slider()).toHaveFocus()
  // Back is the browser's to place, and the switch still leaves the page alone.
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
  await userEvent.click(screen.getByRole('link', { name: 'Console' }))
  expect(scroll).toHaveBeenCalledOnce()
  // Nothing moves for a week that is on the screen already.
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(0, 200, 1000, 400))
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(current()).toHaveTextContent('Console')
  expect(scroll).toHaveBeenCalledOnce()
})

it('lets a finger slide along the weeks, but not while it scrolls the page', () => {
  open('?view=system&as=console&week=' + weeks[2].week)
  const picker = screen.getByTestId('week-picker')
  const finger = { buttons: 1, pointerType: 'touch' }
  fireEvent.pointerDown(picker, { ...at(2), ...finger, clientY: 10 })
  fireEvent.pointerMove(picker, { clientX: at(2).clientX + 12, ...finger, clientY: 90 })
  expect(slider()).toHaveValue('2')
  fireEvent.pointerMove(picker, { ...at(9), ...finger, clientY: 30 })
  expect(slider()).toHaveValue('9')
  // A pen above the glass, and a click without a place, choose nothing.
  fireEvent.pointerMove(picker, { ...at(12), buttons: 0, pointerType: 'pen' })
  fireEvent.click(picker, { clientX: 0, detail: 0 })
  expect(slider()).toHaveValue('9')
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
  const reading = screen.getByTestId('event-counts')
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
  // The place it came from kept the week too.
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Console'))
  expect(slider()).toHaveValue('6')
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

it('keeps the totals, how they are counted, the strongest month and the longest run in every view', () => {
  for (const search of ['?view=system', '?view=system&as=console', '?view=system&as=dial']) {
    const { unmount } = open(search)
    expect(screen.getByLabelText('Headline development statistics')).toHaveTextContent('merged pull requests')
    expect(screen.getByText('How these are counted')).toBeInTheDocument()
    expect(screen.getByText('Strongest month:', { exact: false })).toHaveTextContent(data.summary.strongestMonth?.month ?? '')
    expect(screen.getByText('Longest run:', { exact: false })).toHaveTextContent(String(data.summary.longestStreak))
    expect(within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true })).toHaveLength(weeks.length + 1)
    unmount()
  }
})

it('drops a week still waiting for the address when Back leaves it', async () => {
  open(`?view=system&week=${weeks[1].week}`)
  await userEvent.click(screen.getByRole('link', { name: 'Console' }))
  fireEvent.change(slider(), { target: { value: '7' } })
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Ridges'))
  await act(() => new Promise((done) => setTimeout(done, 350)))
  expect(window.location.search).toBe(`?view=system&week=${weeks[1].week}`)
})

it('draws ten ridges at most, says how many it left out, and gives those no ridge colour', () => {
  const many = Array.from({ length: 13 }, (_, index) => ({
    ...data.repositories[0], key: `k${index}`, displayName: `repo-${index}`, weeklyAttention: weeks.map(() => 20 - index),
  }))
  const shown = { ...data, repositories: many }
  open('?view=system', shown)
  expect(document.querySelectorAll('.ridge')).toHaveLength(10)
  expect(screen.getByText(/3 quieter repositories are only in the table/u)).toBeInTheDocument()
  const tones = readWeeks(shown).repositories?.map(({ tone }) => tone) ?? []
  expect(tones.slice(0, 10)).not.toContain(tones[10])
})

it('says why there are no ridges in an older file, and still opens the console', async () => {
  open('?view=system', { ...data, repositories: data.repositories.map((repository) => ({ ...repository, weeklyAttention: undefined })) })
  expect(screen.getByText(/so there are no ridges to draw/u)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(slider()).toHaveValue(String(busiest))
})

/** The middle of a week on the dial, whose mocked box is 1000 by 400. */
const around = (week: number, radius = 70) => {
  const [x, y] = dialPoint((week + 0.5) / weeks.length, radius).split(',').map(Number)
  return { clientX: 500 + x * 5, clientY: 200 + y * 2, detail: 1 }
}

it('chooses the week a click on the dial points at, and opens it in the console', async () => {
  open('?view=system&as=dial')
  expect(current()).toHaveTextContent('Dial')
  fireEvent.click(screen.getByTestId('week-picker'), around(3))
  expect(slider()).toHaveValue('3')
  expect(screen.getByTestId('dial-reading')).toHaveTextContent(`${weeks[3].total}signal`)
  expect(screen.getByRole('region', { name: `Days of the week of ${weeks[3].label}` })).toBeInTheDocument()
  // The middle shows the total and is on no week.
  fireEvent.click(screen.getByTestId('week-picker'), around(9, 30))
  expect(slider()).toHaveValue('3')
  await userEvent.click(screen.getByRole('link', { name: 'Open in the console' }))
  expect(current()).toHaveTextContent('Console')
  expect(slider()).toHaveValue('3')
  act(() => window.history.back())
  await waitFor(() => expect(current()).toHaveTextContent('Dial'))
  expect(slider()).toHaveValue('3')
})

it('lets a finger turn the dial by the chosen week, and scroll the page from anywhere else on it', () => {
  open('?view=system&as=dial&week=' + weeks[6].week)
  const picker = screen.getByTestId('week-picker')
  const finger = { buttons: 1, pointerType: 'touch' }
  // Even straight across, where a finger on the other pictures would choose.
  fireEvent.pointerDown(picker, { ...around(12), ...finger })
  fireEvent.pointerMove(picker, { ...around(16), ...finger, clientY: around(12).clientY })
  expect(slider()).toHaveValue('6')
  const grip = picker.querySelector<HTMLElement>('[data-grip]')!
  const turned = () => Number(/rotate\((.+)rad\)/u.exec(grip.style.transform)![1])
  expect(turned()).toBeCloseTo(dialAngle(6.5 / weeks.length), 5)
  fireEvent.pointerDown(grip, { ...around(6), ...finger })
  fireEvent.pointerMove(grip, { ...around(7), ...finger })
  expect(slider()).toHaveValue('7')
  fireEvent.pointerMove(grip, { ...around(9), ...finger })
  expect(slider()).toHaveValue('9')
  expect(turned()).toBeCloseTo(dialAngle(9.5 / weeks.length), 5)
  fireEvent.pointerMove(grip, { ...around(12, 20), ...finger })
  expect(slider()).toHaveValue('9')
  // Past the top it stops at the end it came from, instead of jumping to the other one.
  const last = weeks.length - 1
  for (const week of [15, 20, last - 1, 1, 8, 14]) fireEvent.pointerMove(grip, { ...around(week), ...finger })
  expect(slider()).toHaveValue(String(last))
  for (const week of [8, 1, last - 2]) fireEvent.pointerMove(grip, { ...around(week), ...finger })
  expect(slider()).toHaveValue(String(last - 2))
})

it('draws each day of the dial in its week, as long as what was seen, with weekends apart', () => {
  open('?view=system&as=dial&week=' + weeks[4].week)
  const lines = [...document.querySelectorAll('.week-dial__day')].map((line) => {
    const [from, to] = line.getAttribute('d')!.slice(1).split('L').map((place) => place.split(',').map(Number))
    return { line, week: Math.floor(dialPart(to[0], to[1]) * weeks.length), length: Math.hypot(...to) - Math.hypot(...from) }
  })
  const days = weeks.flatMap((week, index) => week.days.flatMap((day, weekday) => (day ? [{ index, weekday, signals: day.signals }] : [])))
  expect(lines.map(({ week }) => week)).toEqual(days.map(({ index }) => index))
  expect(lines.map(({ line }) => line.hasAttribute('data-weekend'))).toEqual(days.map(({ weekday }) => weekday > 4))
  expect(lines.map(({ line }) => line.hasAttribute('data-now'))).toEqual(days.map(({ index }) => index === 4))
  // One more signal is the same extra length wherever it is.
  const long = (signals: number) => lines[days.findIndex((day) => day.signals === signals)].length
  const most = Math.max(...days.map(({ signals }) => signals))
  expect((long(most) - long(1)) / (long(2) - long(1))).toBeCloseTo(most - 1, 0)
  const [start, end] = document.querySelector('.week-dial__week')!.getAttribute('d')!.match(/-?[\d.]+,-?[\d.]+(?=A|L)/gu)!.map((place) => place.split(',').map(Number))
  expect([dialPart(start[0], start[1]) * weeks.length, dialPart(end[0], end[1]) * weeks.length].map((part) => Math.round(part))).toEqual([4, 5])
})

it('draws one line on the dial for every day of the window, and none for a day outside it', () => {
  open('?view=system&as=dial')
  expect(document.querySelectorAll('.week-dial__day')).toHaveLength(data.activity.length)
  expect(document.querySelectorAll('.week-dial__day[data-none]')).toHaveLength(weeks.flatMap(({ days }) => days).filter((day) => day?.signals === 0).length)
  // The table leaves such a day empty instead of writing a zero.
  const partial = weeks.findIndex(({ days }) => days.includes(undefined))
  const row = within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true })[partial + 1]
  expect([...row.querySelectorAll('td')].map((cell) => cell.textContent)).toEqual(weeks[partial].days.map((day) => (day ? String(day.signals) : '')))
})

it('names no class that another room already uses, because its styles stay loaded there', () => {
  const read = (path: string) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '')
  const own = new Set([...read('src/rooms/rhythm.css').matchAll(/\.([a-z][\w-]*)/giu)].map(([, name]) => name))
  const theirs = readdirSync('src/rooms')
    .filter((file) => file.endsWith('.css') && file !== 'rhythm.css')
    .map((file) => `src/rooms/${file}`)
    .concat('src/App.css')
    .flatMap((path) => [...read(path).matchAll(/\.([a-z][\w-]*)/giu)].map(([, name]) => name))
  expect(theirs.filter((name) => own.has(name))).toEqual([])
})
