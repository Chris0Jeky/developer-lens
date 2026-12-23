import { describe, expect, it } from 'vitest'
import { TRIAL_RECORDS } from './detectorReplay'
import { alertWeeks, HISTORY, readWeeks } from './weeklyAlarm'

describe('the rolling median on any weekly record', () => {
  it('gives every score the lab recorded for its invented records', () => {
    for (const record of TRIAL_RECORDS) {
      const readings = readWeeks(
        record.points.map(({ observed }) => (observed.state === 'observed' ? observed.value : undefined)),
      )
      record.points.forEach(({ baseline: { score } }, week) => {
        // The lab writes 0 where there is too little history; here such a week has no reading.
        const expected = score.status === 'measured' ? score.value : 0
        expect(readings[week]?.surprise ?? 0, `${record.role}, week ${week}`).toBeCloseTo(expected, 9)
      })
    }
  })

  it('says nothing until it knows eight weeks, and never reads a missing week as zero', () => {
    const steady = Array.from({ length: 8 }, () => 10)
    expect(readWeeks([...steady.slice(1), 40]).at(-1)).toBeUndefined()
    expect(readWeeks([undefined, ...steady, undefined, 40]).slice(0, HISTORY.needed + 1)).toEqual(
      Array.from({ length: HISTORY.needed + 1 }, () => undefined),
    )
    expect(readWeeks([undefined, ...steady, undefined, 40]).at(-1)).toEqual({ usual: 10, surprise: 120 })
  })

  it('stays silent for five weeks after an alert', () => {
    expect(alertWeeks([undefined, 9, 9, 9, 9, 9, 9, 9], 2.5)).toEqual([1, 7])
    expect(alertWeeks([2.5, 2.6], 2.5)).toEqual([1])
  })
})
