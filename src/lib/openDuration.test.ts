import { describe, expect, it } from 'vitest'
import type { PullRequestMetric } from '../../shared/types'
import { openDuration, stillOpenAt } from './openDuration'

const START = Date.parse('2026-01-01T00:00:00Z')
const at = (day: number) => new Date(START + day * 86_400_000).toISOString()

function change(opened: number, fields: Partial<PullRequestMetric> = {}): PullRequestMetric {
  return { createdAt: at(opened), state: 'OPEN', ...fields } as PullRequestMetric
}
const merged = (days: number) => change(0, { mergedAt: at(days), state: 'MERGED' })

describe('openDuration', () => {
  it('matches a Kaplan-Meier curve worked by hand', () => {
    // Ten changes: finish on day 1, 2, 2, 4, 6; five still open, watched for 3, 5, 10, 10 and 10 days.
    const curve = openDuration(
      [1, 2, 2, 4, 6].map(merged).concat([change(7), change(5), change(0), change(0), change(0)]),
      at(10),
    )!
    expect(curve.steps.map(({ day }) => day)).toEqual([0, 1, 2, 4, 6])
    const expected = [1, 0.9, 0.7, 0.7 * (5 / 6), 0.7 * (5 / 6) * (3 / 4)]
    curve.steps.forEach((step, index) => expect(step.stillOpen).toBeCloseTo(expected[index]))
    expect(curve).toMatchObject({ finished: 5, unfinished: 5, finishedMedianDays: 2, longestUnfinishedDays: 10 })
    expect(curve.medianDays).toBe(6)
    expect(stillOpenAt(curve, 3)).toBeCloseTo(0.7)
  })

  it('reads the same half with and without the open ones when none are open', () => {
    for (const count of [10, 11, 14, 20, 26]) {
      const curve = openDuration(Array.from({ length: count }, (_, index) => merged(index + 1)), at(40))!
      expect(curve.medianDays).toBe(Math.ceil(count / 2))
      expect(curve.finishedMedianDays).toBe(curve.medianDays)
    }
  })

  it('stops where fewer than three changes are left', () => {
    const curve = openDuration([1, 1, 1, 1, 1, 1, 1, 1, 5, 9].map(merged), at(20))!
    expect(curve.lastDay).toBe(1)
    expect(curve.steps.at(-1)).toEqual({ day: 1, stillOpen: expect.closeTo(0.2) })
  })

  it('leaves out a finished change without a date, and says how many', () => {
    const ten = Array.from({ length: 10 }, () => merged(2))
    expect(openDuration([...ten, change(0, { state: 'CLOSED' })], at(20))!.undated).toBe(1)
  })

  it('treats a change finished after the window as still open in it', () => {
    const curve = openDuration([...Array.from({ length: 9 }, () => merged(2)), merged(30)], at(20))!
    expect(curve).toMatchObject({ finished: 9, unfinished: 1, longestUnfinishedDays: 20 })
  })

  it('draws nothing from fewer than ten changes', () => {
    expect(openDuration(Array.from({ length: 9 }, () => merged(2)), at(20))).toBeUndefined()
  })
})
