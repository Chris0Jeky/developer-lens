import type { RepositoryMetric, WeeklyActivity } from '../../shared/types'

/** Weeks of activity that count as "now" at any point in the window. */
export const TRAILING_WEEKS = 4
/** More lights than this stop being readable on a phone; the rest stay in the ledger. */
export const MAX_LIGHTS = 12
/** Half-width of the drawing in sky units; the ring at 1 keeps a margin for names. */
export const SKY_EXTENT = 1.16

export interface SkyWeek {
  week: string
  label: string
  total: number
}

export interface SkyLight {
  key: string
  name: string
  color: string
  isPrivate: boolean
  /** Fixed direction from the centre, in radians. Only the distance carries meaning. */
  angle: number
  /** Which side of the light its name stands on, fixed for the whole window. */
  nameAbove: boolean
  weights: number[]
  /** Part of the trailing four weeks this repository held, week by week, 0 to 1. */
  shares: number[]
  /** All activity up to and including each week. */
  cumulative: number[]
  firstWeek: number
  lastWeek: number
}

export interface Sky {
  weeks: SkyWeek[]
  lights: SkyLight[]
  /** Repositories that were observed but not drawn. */
  hiddenCount: number
  peakCumulative: number
}

export interface SkyMoment {
  week: number
  title: string
  detail: string
  repositoryKey?: string
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

/** The same direction, as an angle between minus half a turn and half a turn. */
export function turn(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/**
 * Turns the weekly series into positions. Returns undefined when the dashboard file was written
 * before repositories carried a weekly series, so a caller can say so instead of drawing a guess.
 */
export function buildSky(
  repositories: readonly RepositoryMetric[],
  weekly: readonly WeeklyActivity[],
): Sky | undefined {
  const series = repositories.flatMap((repository) =>
    repository.weeklyAttention?.length === weekly.length
      ? [{ repository, weights: repository.weeklyAttention }]
      : [],
  )
  if (series.length !== repositories.length || series.length === 0 || weekly.length === 0) {
    return undefined
  }
  const trailing = (weights: readonly number[], week: number) =>
    sum(weights.slice(Math.max(0, week - TRAILING_WEEKS + 1), week + 1))
  const trailingTotals = weekly.map((_, week) =>
    sum(series.map(({ weights }) => trailing(weights, week))),
  )
  // Whoever leads some week is always drawn, latest first, so a caption never names the wrong leader.
  // ponytail: holds for up to MAX_LIGHTS different leaders in one window.
  const leaders = weekly
    .map((_, week) => series.reduce((best, next) => (trailing(next.weights, week) > trailing(best.weights, week) ? next : best)))
    .reverse()
  const drawn = new Set(
    [...new Set([...leaders, ...series])]
      .filter(({ weights }) => weights.some((weight) => weight > 0))
      .slice(0, MAX_LIGHTS),
  )
  const lights = series
    .filter((entry) => drawn.has(entry))
    .map(({ repository, weights }, index): SkyLight => {
      let running = 0
      return {
        key: repository.key,
        name: repository.displayName,
        color: repository.languageColor ?? '#c9d3dc',
        isPrivate: repository.isPrivate,
        angle: index * GOLDEN_ANGLE - Math.PI / 2,
        nameAbove: false,
        weights,
        shares: weekly.map((_, week) => {
          const total = trailingTotals[week]
          return total > 0
            ? trailing(weights, week) / total
            : 0
        }),
        cumulative: weights.map((weight) => (running += weight)),
        firstWeek: weights.findIndex((weight) => weight > 0),
        lastWeek: weights.findLastIndex((weight) => weight > 0),
      }
    })
  const peakCumulative = Math.max(1, ...lights.map((light) => light.cumulative.at(-1) ?? 0))
  placeNames(lights, weekly.length, peakCumulative)
  return {
    weeks: weekly.map(({ week, label, total }) => ({ week, label, total })),
    lights,
    hiddenCount: repositories.length - lights.length,
    peakCumulative,
  }
}

/** Reads a weekly series at a point between two weeks. */
export function valueAt(series: readonly number[], playhead: number): number {
  const before = Math.max(0, Math.min(series.length - 1, Math.floor(playhead)))
  const after = Math.min(series.length - 1, before + 1)
  const mix = Math.max(0, Math.min(1, playhead - before))
  return series[before] * (1 - mix) + series[after] * mix
}

/** Distance from the centre, 0 to 1. Sixty per cent of the month or more sits at the middle. */
export function radiusForShare(share: number): number {
  return 1 - 0.86 * Math.min(1, Math.max(0, share) / 0.6) ** 0.6
}

export function lightPosition(light: SkyLight, playhead: number): { x: number; y: number } {
  const radius = radiusForShare(valueAt(light.shares, playhead))
  return { x: Math.cos(light.angle) * radius, y: Math.sin(light.angle) * radius }
}

export function lightSize(light: SkyLight, playhead: number, peakCumulative: number): number {
  return 9 + Math.sqrt(valueAt(light.cumulative, playhead) / peakCumulative) * 34
}

/** The sky on a small phone, where names have the least room. */
const PHONE = { width: 358, height: 400, letter: 6.4, line: 15 }

/**
 * Puts each name above or below its light, whichever leaves the fewest names touching across the
 * window. The side never changes during play, so nothing jumps.
 */
function placeNames(lights: SkyLight[], weekCount: number, peakCumulative: number): void {
  const nameBox = (light: SkyLight, week: number) => {
    const { x, y } = lightPosition(light, week)
    const width = light.name.length * PHONE.letter + (light.isPrivate ? 13 : 0)
    const across = (x / SKY_EXTENT + 1) / 2
    const offset = lightSize(light, week, peakCumulative) / 2 + 5
    const middle = ((y / SKY_EXTENT + 1) / 2) * PHONE.height
    return {
      left: across * (PHONE.width - width),
      width,
      top: light.nameAbove ? middle - offset - PHONE.line : middle + offset,
    }
  }
  const touching = (light: SkyLight) => {
    let count = 0
    for (let week = light.firstWeek; week < weekCount; week += 1) {
      const box = nameBox(light, week)
      for (const other of lights) {
        if (other === light || week < other.firstWeek) continue
        const next = nameBox(other, week)
        if (
          box.left < next.left + next.width &&
          next.left < box.left + box.width &&
          Math.abs(box.top - next.top) < PHONE.line
        ) {
          count += 1
        }
      }
    }
    return count
  }
  // ponytail: three greedy passes, not a full search; enough for the 12 lights that are ever drawn.
  for (let pass = 0; pass < 3; pass += 1) {
    for (const light of lights) {
      const before = touching(light)
      light.nameAbove = !light.nameAbove
      if (touching(light) >= before) light.nameAbove = !light.nameAbove
    }
  }
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}

function leaderAt(sky: Sky, week: number): SkyLight | undefined {
  const leader = sky.lights.reduce<SkyLight | undefined>(
    (best, light) => (!best || light.shares[week] > best.shares[week] ? light : best),
    undefined,
  )
  return leader && leader.shares[week] > 0 ? leader : undefined
}

/**
 * The weeks worth stopping at: who opens, who arrives, who takes the lead, who goes quiet, the
 * busiest week and the end. Every sentence restates numbers that are on the screen that week.
 */
export function skyMoments(sky: Sky): SkyMoment[] {
  const last = sky.weeks.length - 1
  if (last < TRAILING_WEEKS) return []
  const moments: Array<SkyMoment & { rank: number }> = []

  const openingWeek = TRAILING_WEEKS - 1
  const opener = leaderAt(sky, openingWeek)
  if (opener) {
    moments.push({
      rank: 0,
      week: openingWeek,
      repositoryKey: opener.key,
      title: `It opens around ${opener.name}`,
      detail: `${percent(opener.shares[openingWeek])} of the first four weeks' visible activity is there.`,
    })
  }

  // A new lead counts once it has lasted three weeks, so a single busy week does not move the story.
  let leader = opener
  for (let week = openingWeek + 1; week <= last - 2; week += 1) {
    const candidate = leaderAt(sky, week)
    if (!candidate || candidate === leader) continue
    if (leader && candidate.shares[week] <= leader.shares[week]) continue
    if (leaderAt(sky, week + 1) !== candidate || leaderAt(sky, week + 2) !== candidate) continue
    moments.push({
      rank: 2,
      week,
      repositoryKey: candidate.key,
      title: `${candidate.name} moves to the centre`,
      detail: `It holds ${percent(candidate.shares[week])} of these four weeks${leader ? `, ahead of ${leader.name} at ${percent(leader.shares[week])}` : ''}.`,
    })
    leader = candidate
  }

  for (const light of sky.lights) {
    if (light.firstWeek >= TRAILING_WEEKS) {
      moments.push({
        rank: 1,
        week: light.firstWeek,
        repositoryKey: light.key,
        title: `${light.name} appears`,
        detail: 'This is its first visible activity in the window. Earlier work, if any, is outside it.',
      })
    }
    const quietFrom = light.lastWeek + TRAILING_WEEKS
    if (quietFrom <= last) {
      moments.push({
        rank: 1,
        week: quietFrom,
        repositoryKey: light.key,
        title: `${light.name} goes quiet`,
        detail: `Nothing visible since the week of ${sky.weeks[light.lastWeek].label}. Quiet can mean finished, paused or simply not seen.`,
      })
    }
  }

  const busiest = sky.weeks.reduce((best, week, index) => (week.total > sky.weeks[best].total ? index : best), 0)
  if (sky.weeks[busiest].total > 0) {
    moments.push({
      rank: 3,
      week: busiest,
      title: 'The busiest week',
      detail: `${sky.weeks[busiest].total} visible events. A tall week says when work showed up, not how much it mattered.`,
    })
  }

  const closer = leaderAt(sky, last)
  if (closer) {
    moments.push({
      rank: 0,
      week: last,
      repositoryKey: closer.key,
      title: `It ends around ${closer.name}`,
      detail: `${percent(closer.shares[last])} of the last four weeks' visible activity is there.`,
    })
  }

  // One stop per week and at most seven in all; the opening and the ending always stay.
  const kept = new Map<number, SkyMoment & { rank: number }>()
  for (const moment of moments.sort((a, b) => a.rank - b.rank || a.week - b.week)) {
    if (kept.size >= 7) break
    if (!kept.has(moment.week)) kept.set(moment.week, moment)
  }
  return [...kept.values()]
    .sort((a, b) => a.week - b.week)
    .map(({ rank: _rank, ...moment }) => moment)
}
