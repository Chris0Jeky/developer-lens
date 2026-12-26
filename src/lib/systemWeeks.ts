import type { ActivityDay, DashboardData, WeeklyActivity } from '../../shared/types'

/** More ridges than this stop being readable; the rest stay in the table below them. */
export const MAX_RIDGES = 10

/**
 * One colour per ridge. Language colours would repeat: two repositories in the same language,
 * or two languages with nearly the same blue, could not be told apart.
 */
const TONES = [
  '#f0be73', '#6da8ff', '#ff8f6b', '#6fd6bf', '#b592ff',
  '#c9dd6b', '#ff8cb4', '#58cbe8', '#e2d3b4', '#74cf7e',
] as const
/** Past the ridges there is no colour left that a reader could match to one. */
const UNDRAWN = '#93a5b2'

/** The four kinds of event, in the order every view lists them. */
export const EVENT_KINDS = [
  { key: 'commits', label: 'Commits', one: 'commit', many: 'commits', tone: '#f0be73' },
  { key: 'pullRequests', label: 'Pull requests opened', one: 'pull request', many: 'pull requests', tone: '#6da8ff' },
  { key: 'reviews', label: 'Reviews', one: 'review', many: 'reviews', tone: '#83cdbd' },
  { key: 'issues', label: 'Issues', one: 'issue', many: 'issues', tone: '#ff8cb4' },
] as const

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export interface SystemDay {
  date: string
  signals: number
  /** 0 is quiet, 5 the most. Logarithmic, so one huge day does not erase the others. */
  level: number
  /** What was seen that day, leaving out what was not. */
  mix: string[]
}

export interface SystemWeek extends WeeklyActivity {
  /** Monday to Sunday. A day outside the window is undefined, which is not a quiet day. */
  days: Array<SystemDay | undefined>
  /** Signals GitHub only counted, without saying what they were. */
  withoutDetail: number
}

export interface SystemRepository {
  key: string
  name: string
  isPrivate: boolean
  tone: string
  weights: number[]
  total: number
}

export interface SystemWeeks {
  weeks: SystemWeek[]
  /** Most weight first. Undefined when the file was written before repositories had weekly numbers. */
  repositories: SystemRepository[] | undefined
  /** The week a view opens on when the address names none. */
  busiest: number
  /** The largest weekly count of any kind of event: every kind is drawn against it. */
  mostEvents: number
}

export function counted(value: number, one: string, many = `${one}s`): string {
  return `${value.toLocaleString('en-GB')} ${value === 1 ? one : many}`
}

function signalsOn(day: ActivityDay): number {
  return Math.max(day.contributions, day.commits + day.pullRequests + day.reviews + day.issues) + day.localCommits
}

function levelOf(signals: number, most: number): number {
  if (signals <= 0) return 0
  const part = Math.log1p(signals) / Math.log1p(Math.max(1, most))
  return 1 + [0.22, 0.42, 0.62, 0.8].filter((step) => part >= step).length
}

function readDay(day: ActivityDay, most: number): SystemDay {
  const signals = signalsOn(day)
  const known = day.commits + day.localCommits + day.pullRequests + day.reviews + day.issues
  const mix: Array<[number, string, string?]> = [
    [day.commits, 'commit'],
    [day.localCommits, 'local-only commit'],
    [day.pullRequests, 'pull request'],
    [day.reviews, 'review'],
    [day.issues, 'issue'],
    [signals - known, 'without detail', 'without detail'],
  ]
  return {
    date: day.date,
    signals,
    level: levelOf(signals, most),
    mix: mix.filter(([value]) => value > 0).map(([value, one, many]) => counted(value, one, many)),
  }
}

/** The one reading of the weekly data. Every view of the Rhythm section draws from this. */
export function readWeeks(data: Pick<DashboardData, 'activity' | 'repositories' | 'weekly'>): SystemWeeks {
  const most = Math.max(1, ...data.activity.map(signalsOn))
  const days = new Map(data.activity.map((day) => [day.date, readDay(day, most)]))
  const weeks = data.weekly.map((week): SystemWeek => ({
    ...week,
    days: Array.from({ length: 7 }, (_, index) =>
      days.get(new Date(Date.parse(week.week) + index * 86_400_000).toISOString().slice(0, 10)),
    ),
    withoutDetail: Math.max(0, week.total - week.commits - week.pullRequests - week.reviews - week.issues),
  }))
  const complete = data.repositories.every(({ weeklyAttention }) => weeklyAttention?.length === weeks.length)
  return {
    weeks,
    repositories: complete
      ? data.repositories
          .map(({ displayName, isPrivate, key, weeklyAttention = [] }) => ({
            key,
            name: displayName,
            isPrivate,
            weights: weeklyAttention,
            total: weeklyAttention.reduce((sum, weight) => sum + weight, 0),
          }))
          .sort((a, b) => b.total - a.total)
          .map((repository, index) => ({ ...repository, tone: TONES[index] ?? UNDRAWN }))
      : undefined,
    busiest: weeks.reduce((best, week, index) => (week.total > weeks[best].total ? index : best), 0),
    mostEvents: Math.max(1, ...weeks.flatMap((week) => EVENT_KINDS.map(({ key }) => week[key]))),
  }
}

// These labels are fixed to en-GB and UTC. Reuse the twelve labels across dial interactions.
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const monthLabels = Array.from({ length: 12 }, (_, month) => shortMonth.format(Date.UTC(2000, month, 1)).slice(0, 3))

/** Where each month starts, leaving out a first one too short to carry its name. */
export function monthMarks(weeks: ReadonlyArray<Pick<WeeklyActivity, 'week'>>): Array<{ week: number; label: string }> {
  const marks: Array<{ week: number; label: string }> = []
  let previous: number | undefined
  weeks.forEach(({ week }, index) => {
    const date = new Date(week)
    const month = date.getUTCMonth()
    if (!Object.is(month, previous)) {
      // Preserve the Date API's previous display for an unparseable week.
      marks.push({ week: index, label: monthLabels[month] ?? date.toString().slice(0, 3) })
      previous = month
    }
  })
  return (marks[1]?.week ?? 4) > 2 ? marks : marks.slice(1)
}

/** A line through the exact weekly values: flat at every week, so it never rises above a number. */
export function ridgeLine(weights: readonly number[], peak: number): string {
  const height = (weight: number) => Math.round((100 - (weight / Math.max(1, peak)) * 100) * 100) / 100
  let path = `M0,${height(weights[0] ?? 0)}`
  weights.forEach((weight, index) => {
    const y = height(weight)
    if (index === 0) path += `L0.5,${y}`
    else path += `C${index},${height(weights[index - 1])} ${index},${y} ${index + 0.5},${y}`
  })
  return `${path}L${weights.length},${height(weights.at(-1) ?? 0)}`
}

/** The dial runs clockwise from just right of the top to just left of it, so its two ends never touch. */
const OPEN = 0.16

/** How far a part of the way round is turned from the top, in radians. */
export const dialAngle = (part: number) => OPEN + part * (2 * Math.PI - 2 * OPEN)

/** The place at a part of the way round, for a dial drawn around 0,0. */
export function dialPoint(part: number, radius: number): string {
  const angle = dialAngle(part)
  return `${(Math.sin(angle) * radius).toFixed(2)},${(-Math.cos(angle) * radius).toFixed(2)}`
}

/** The part of the way round the dial, from 0 to 1, that a place in its box points at. */
export function dialPart(x: number, y: number): number {
  const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)
  return Math.max(0, Math.min(1, (angle - OPEN) / (2 * Math.PI - 2 * OPEN)))
}
