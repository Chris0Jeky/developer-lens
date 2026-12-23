import type { PullRequestMetric } from '../../shared/types'

const DAY_MS = 86_400_000
/** Fewer changes than this say more about luck than about the repositories. */
export const MINIMUM_CHANGES = 10
/** The curve stops once fewer changes than this are left to learn from. */
export const MINIMUM_AT_RISK = 3

export interface OpenDuration {
  steps: Array<{ day: number; stillOpen: number }>
  /** The last day with enough changes behind it. */
  lastDay: number
  finished: number
  unfinished: number
  /** Closed or merged with no usable date. Left out, and counted here. */
  undated: number
  /** Days until half have finished; undefined when the curve never gets that low. */
  medianDays?: number
  /** Middle duration of the finished ones alone, which is what an average quietly reports. */
  finishedMedianDays?: number
  longestUnfinishedDays?: number
}

function middle(sorted: readonly number[]): number | undefined {
  if (sorted.length === 0) return undefined
  const half = sorted.length / 2
  return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2
}

/**
 * Kaplan-Meier estimate of how long a pull request stays open. One that is still open counts for
 * as long as it has been watched, instead of being dropped or treated as finished today.
 */
export function openDuration(pullRequests: readonly PullRequestMetric[], observedTo: string): OpenDuration | undefined {
  const end = Date.parse(observedTo)
  const watched: Array<{ days: number; finished: boolean }> = []
  let undated = 0
  for (const pullRequest of pullRequests) {
    const opened = Date.parse(pullRequest.createdAt)
    const closed = pullRequest.mergedAt ?? pullRequest.closedAt
    const ended = closed ? Date.parse(closed) : undefined
    const finishedWithoutDate = !closed && pullRequest.state.toUpperCase() !== 'OPEN'
    if (finishedWithoutDate || !(opened <= end) || (ended !== undefined && !(ended >= opened))) {
      undated += 1
      continue
    }
    const finished = ended !== undefined && ended <= end
    watched.push({ days: ((finished ? ended : end) - opened) / DAY_MS, finished })
  }
  if (watched.length < MINIMUM_CHANGES) return undefined

  watched.sort((a, b) => a.days - b.days)
  const finished = watched.filter((change) => change.finished).map(({ days }) => days)
  const unfinished = watched.filter((change) => !change.finished)
  const steps = [{ day: 0, stillOpen: 1 }]
  let stillOpen = 1
  let lastDay = 0
  for (const day of new Set(watched.map(({ days }) => days))) {
    const atRisk = watched.filter((change) => change.days >= day).length
    if (atRisk < MINIMUM_AT_RISK) break
    lastDay = day
    const ending = watched.filter((change) => change.finished && change.days === day).length
    if (ending === 0) continue
    stillOpen *= 1 - ending / atRisk
    steps.push({ day, stillOpen })
  }
  return {
    steps,
    lastDay,
    finished: finished.length,
    unfinished: unfinished.length,
    undated,
    medianDays: steps.find((step) => step.stillOpen <= 0.5)?.day,
    finishedMedianDays: middle(finished),
    longestUnfinishedDays: unfinished.at(-1)?.days,
  }
}

export function stillOpenAt(curve: OpenDuration, day: number): number {
  return curve.steps.findLast((step) => step.day <= day)?.stillOpen ?? 1
}
