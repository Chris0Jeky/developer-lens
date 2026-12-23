/** Weeks a method stays silent after an alert. Checked against every recorded alert in the tests. */
export const COOLDOWN_WEEKS = 6
/** The setting the lab's trial used for the rolling median. */
export const LAB_THRESHOLD = 2.5
/** How far the reader can turn it, in either exhibit. */
export const THRESHOLD_RANGE = { min: 1, max: 6, step: 0.1 } as const

/** Fixed by the lab's rolling median: twelve weeks back, and silence until eight of them are known. */
export const HISTORY = { weeks: 12, needed: 8, smallestSpread: 0.25 } as const

/** Where a week sits along a record, from the left edge. */
export function weekPercent(weekCount: number, week: number): string {
  return `${((week + 0.5) / weekCount) * 100}%`
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export interface WeekReading {
  /** The middle of the weeks before it. */
  usual: number
  /** Distance from the usual, measured in how much those weeks themselves moved. */
  surprise: number
}

/**
 * The rolling median of the lab's Method Trial, week by week. A missing week has no reading and
 * never counts as zero in the history of a later one.
 */
export function readWeeks(values: readonly (number | undefined)[]): (WeekReading | undefined)[] {
  return values.map((value, week) => {
    if (value === undefined) return undefined
    const history = values
      .slice(Math.max(0, week - HISTORY.weeks), week)
      .filter((entry): entry is number => entry !== undefined)
    if (history.length < HISTORY.needed) return undefined
    const usual = median(history)
    const spread = 1.4826 * median(history.map((entry) => Math.abs(entry - usual)))
    return { usual, surprise: Math.abs(value - usual) / Math.max(spread, HISTORY.smallestSpread) }
  })
}

/** The weeks that raise an alert at one setting. A week without a score stays silent. */
export function alertWeeks(scores: readonly (number | undefined)[], threshold: number): number[] {
  const alerts: number[] = []
  scores.forEach((score, week) => {
    if (score === undefined || score <= threshold) return
    if (week - (alerts.at(-1) ?? -COOLDOWN_WEEKS) >= COOLDOWN_WEEKS) alerts.push(week)
  })
  return alerts
}
