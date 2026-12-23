import { describe, expect, it } from 'vitest'
import type { RepositoryMetric, WeeklyActivity } from '../../shared/types'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { buildSky, RINGS } from './attentionSky'
import { chooseSides, estimateFrame, labelsWithRoom } from './skyNames'

const weeks = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ week: `w${index}`, label: `w${index}`, total: 1 })) as WeeklyActivity[]
const repository = (key: string, weeklyAttention: number[]) =>
  ({ key, displayName: key, isPrivate: false, weeklyAttention }) as unknown as RepositoryMetric

// A real browser measures the overlaps in scripts/skySmoke.mjs. This samples every fifteenth
// publication day; all 366 passed when it was written.
describe('labels of the opening map', () => {
  it.each(['6m', '12m'] as const)('names the sample at phone width through the publication year, %s', (range) => {
    for (let offset = 0; offset < 366; offset += 15) {
      const now = new Date(Date.UTC(2026, 11, 23 + offset, 9))
      const demo = analyzeDataset(createDemoDataset(range, now))
      const sky = buildSky(demo.repositories, demo.weekly)!
      const frame = estimateFrame(sky)
      const sides = chooseSides(sky, frame)
      const last = sky.weeks.length - 1
      let named = 0
      let lit = 0
      for (let playhead = 0; playhead <= last; playhead += 0.25) {
        named += labelsWithRoom(sky, frame, sides, playhead).names.size
        lit += sky.lights.filter((light) => playhead > light.firstWeek - 1).length
      }
      expect(named / lit, now.toISOString()).toBeGreaterThan(0.9)
      expect(labelsWithRoom(sky, frame, sides, last).names.size, now.toISOString()).toBeGreaterThanOrEqual(sky.lights.length - 1)
    }
  })

  it('leaves out what has no room, keeps the leader, and lets the chosen light speak first', () => {
    const crowd = Array.from({ length: 12 }, (_, index) =>
      repository(`a-very-long-repository-name-number-${index}`, [index === 7 ? 9 : 1]),
    )
    const sky = buildSky(crowd, weeks(1))!
    const frame = estimateFrame(sky)
    const sides = chooseSides(sky, frame)
    const { names } = labelsWithRoom(sky, frame, sides, 0)
    expect(names.size).toBeLessThan(12)
    expect(names).toContain(crowd[7].key)
    // A light on its own has room for its name on some side; the crowd around it is what hides it.
    const rescued = sky.lights.filter(
      ({ key }) => !names.has(key) && labelsWithRoom(sky, frame, sides, 0, key).names.has(key),
    )
    expect(rescued.length).toBeGreaterThan(0)
  })

  it('never lets the chosen name leave the drawing', () => {
    const sky = buildSky([repository('a', [1])], weeks(1))!
    const [{ key }] = sky.lights
    const frame = { ...estimateFrame(sky), names: { [key]: 400 } }
    expect(labelsWithRoom(sky, frame, chooseSides(sky, frame), 0, key).names.size).toBe(0)
  })

  it('gives a ring label up when a light stands on it', () => {
    const sky = buildSky([repository('a', [1])], weeks(1))!
    const frame = estimateFrame(sky)
    expect(labelsWithRoom(sky, frame, chooseSides(sky, frame), 0).rings.size).toBe(RINGS.length)
    // Ring labels stand straight below the centre.
    sky.lights[0].angle = Math.PI / 2
    sky.lights[0].shares = [0.5]
    expect(labelsWithRoom(sky, frame, chooseSides(sky, frame), 0).rings).not.toContain('half')
  })
})
