import { describe, expect, it } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import type { RepositoryMetric, WeeklyActivity } from '../../shared/types'
import { buildSky, lightPosition, radiusForShare, skyMoments, valueAt } from './attentionSky'

function repository(name: string, weeklyAttention?: number[]): RepositoryMetric {
  return { key: name, displayName: name, isPrivate: false, weeklyAttention } as RepositoryMetric
}

function weeks(count: number, totals: Record<number, number> = {}): WeeklyActivity[] {
  return Array.from({ length: count }, (_, index) => ({
    week: `w${index}`,
    label: `week ${index}`,
    total: totals[index] ?? 1,
  })) as WeeklyActivity[]
}

describe('buildSky', () => {
  it('gives each repository its part of the last four weeks', () => {
    const sky = buildSky([repository('a', [4, 0, 0, 0, 0]), repository('b', [0, 4, 0, 0, 4])], weeks(5))!
    const [a, b] = sky.lights
    expect(a.shares).toEqual([1, 0.5, 0.5, 0.5, 0])
    expect(b.shares).toEqual([0, 0.5, 0.5, 0.5, 1])
    expect(b.cumulative).toEqual([0, 4, 4, 4, 8])
    expect([b.firstWeek, b.lastWeek]).toEqual([1, 4])
  })

  it('draws nothing when any repository lacks a full weekly series, rather than guessing', () => {
    expect(buildSky([repository('a', [1, 1]), repository('b')], weeks(2))).toBeUndefined()
    expect(buildSky([repository('a', [1])], weeks(2))).toBeUndefined()
    expect(buildSky([], weeks(2))).toBeUndefined()
  })

  it('uses both sides for names when many lights would crowd one', () => {
    const steady = [1, 1, 1, 1, 1]
    const crowd = Array.from({ length: 9 }, (_, index) => repository(`a-long-repository-name-${index}`, steady))
    const apart = buildSky([repository('a', steady), repository('b', steady)], weeks(5))!
    expect(apart.lights.map((light) => light.nameAbove)).toEqual([false, false])
    expect(new Set(buildSky(crowd, weeks(5))!.lights.map((light) => light.nameAbove)).size).toBe(2)
  })

  it('always draws a repository that leads some week, however small its total', () => {
    const steady = Array.from({ length: 13 }, (_, index) => repository(`steady-${index}`, [9, 9, 9, 9, 0, 0, 0, 0]))
    const sky = buildSky([...steady, repository('late', [0, 0, 0, 0, 0, 0, 0, 5])], weeks(8))!
    expect(sky.lights).toHaveLength(12)
    expect(skyMoments(sky).at(-1)?.title).toBe('It ends around late')
  })

  it('counts repositories it leaves out', () => {
    const many = Array.from({ length: 14 }, (_, index) => repository(`r${index}`, [1]))
    const sky = buildSky([...many, repository('silent', [0])], weeks(1))!
    expect(sky.lights).toHaveLength(12)
    expect(sky.hiddenCount).toBe(3)
  })

  it('reads the weekly series the analyser writes, and it adds up to the engagement it came from', () => {
    const demo = analyzeDataset(createDemoDataset('6m'))
    expect(buildSky(demo.repositories, demo.weekly)).toBeDefined()
    for (const metric of demo.repositories) {
      const total = metric.weeklyAttention!.reduce((sum, value) => sum + value, 0)
      expect(metric.weeklyAttention).toHaveLength(demo.weekly.length)
      expect(total).toBe(metric.engagement)
    }
  })

  // The public page is rebuilt on whatever day a change merges, so these beats must not depend on it.
  it('tells the one-year sample the same way on every publication day', () => {
    for (let offset = 0; offset < 366; offset += 5) {
      const now = new Date(Date.UTC(2026, 11, 23 + offset, 9))
      const demo = analyzeDataset(createDemoDataset('12m', now))
      const titles = skyMoments(buildSky(demo.repositories, demo.weekly)!).map(({ title }) => title)
      expect(titles, now.toISOString()).toEqual(
        expect.arrayContaining(['It opens around signal-garden', 'relay-api appears', 'It ends around prism-core']),
      )
    }
  })
})

describe('positions', () => {
  it('moves inward as the share grows and never leaves the outer ring', () => {
    expect(radiusForShare(0)).toBe(1)
    expect(radiusForShare(0.1)).toBeGreaterThan(radiusForShare(0.25))
    expect(radiusForShare(0.6)).toBeCloseTo(0.14)
    expect(radiusForShare(1)).toBeCloseTo(0.14)
  })

  it('reads between two weeks and stops at the ends', () => {
    expect(valueAt([0, 10], 0.25)).toBe(2.5)
    expect(valueAt([0, 10], -3)).toBe(0)
    expect(valueAt([0, 10], 9)).toBe(10)
  })

  it('keeps a light in one direction while its distance changes', () => {
    const [light] = buildSky([repository('a', [4, 0, 0, 0, 0]), repository('b', [0, 1, 1, 1, 1])], weeks(5))!.lights
    expect(lightPosition(light, 0).x).toBeCloseTo(0)
    expect(lightPosition(light, 4)).toEqual({ x: expect.closeTo(0), y: -1 })
  })
})

describe('skyMoments', () => {
  const steady = [5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0]
  const rising = [0, 0, 0, 0, 0, 9, 9, 9, 9, 9, 9, 9]

  it('tells the opening, an arrival, a lasting change of lead, a silence and the end', () => {
    const sky = buildSky([repository('old', steady), repository('new', rising)], weeks(12, { 6: 30 }))!
    expect(skyMoments(sky).map(({ week, title }) => [week, title])).toEqual([
      [3, 'It opens around old'],
      [5, 'new appears'],
      [6, 'new moves to the centre'],
      [9, 'old goes quiet'],
      [11, 'It ends around new'],
    ])
  })

  it('counts a new lead after three weeks and ignores a shorter one', () => {
    const burst = [1, 1, 1, 1, 1, 18, 1, 1, 1, 1, 1, 1]
    const flat = Array.from({ length: 12 }, () => 5)
    const answering = flat.map((value, week) => (week === 7 ? 9 : value))
    const titles = (first: number[]) =>
      skyMoments(buildSky([repository('first', first), repository('burst', burst)], weeks(12))!).map(({ title }) => title)
    expect(titles(flat)).toContain('burst moves to the centre')
    expect(titles(answering)).not.toContain('burst moves to the centre')
  })

  it('does not call a tie a change of lead', () => {
    const first = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5]
    const second = [1, 1, 1, 1, 5, 5, 5, 5, 5, 5]
    for (const order of [[first, second], [second, first]]) {
      const sky = buildSky(order.map((series, index) => repository(`r${index}`, series)), weeks(10))!
      expect(skyMoments(sky).some(({ title }) => title.includes('moves to the centre'))).toBe(false)
    }
  })

  it('says nothing about a window too short to compare', () => {
    expect(skyMoments(buildSky([repository('a', [1, 1])], weeks(2))!)).toEqual([])
  })
})
