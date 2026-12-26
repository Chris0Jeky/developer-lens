import { describe, expect, it } from 'vitest'
import { formatWeek, precisePercentage, weekEnds } from './format'

describe('precisePercentage', () => {
  it('never renders a positive share as zero', () => {
    expect(precisePercentage(0)).toBe('0%')
    expect(precisePercentage(0.0004)).toBe('<0.1%')
    expect(precisePercentage(0.004)).toBe('0.4%')
    expect(precisePercentage(0.452)).toBe('45%')
  })
})

describe('weekEnds', () => {
  it('gives the years only when a run of weeks crosses into another one', () => {
    expect(weekEnds('2026-06-29', '2026-12-14')).toEqual(['29 Jun', '14 Dec'])
    expect(weekEnds('2025-12-29', '2026-12-14')).toEqual(['29 Dec 2025', '14 Dec 2026'])
  })

  it('names September as every other page does', () => {
    expect(formatWeek('2026-09-14')).toBe('14 Sep')
  })
})
