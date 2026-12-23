import { describe, expect, it } from 'vitest'
import { plantedAt, readAlerts, recordedAlerts, replayAlerts, TRIAL_RECORDS } from './detectorReplay'

const [instrument, quiet, work] = TRIAL_RECORDS

describe('the detector replay', () => {
  it('raises exactly the alerts the lab recorded, at the thresholds the lab used', () => {
    for (const record of TRIAL_RECORDS) {
      for (const [method, threshold] of [['baseline', 2.5], ['candidate', 0.05]] as const) {
        expect(replayAlerts(record, method, threshold)).toEqual(recordedAlerts(record, method))
      }
    }
  })

  it('knows what was planted in each record', () => {
    expect(plantedAt(instrument)).toEqual({ week: 60, kind: 'instrument' })
    expect(plantedAt(quiet)).toBeUndefined()
    expect(plantedAt(work)).toEqual({ week: 60, kind: 'work' })
  })

  it('counts an alert on a changed instrument as false', () => {
    expect(readAlerts(instrument, [60])).toEqual({ caught: false, falseAlerts: 1 })
    expect(readAlerts(work, [59, 60, 68, 69])).toEqual({ caught: true, falseAlerts: 2 })
    expect(readAlerts(quiet, [])).toEqual({ caught: false, falseAlerts: 0 })
  })

  it('has no baseline setting that catches the change without a false alert, as the exhibit says', () => {
    for (let threshold = 1; threshold <= 6; threshold += 0.05) {
      const readings = TRIAL_RECORDS.map((record) => readAlerts(record, replayAlerts(record, 'baseline', threshold)))
      const perfect = readings.some(({ caught }) => caught) && readings.every(({ falseAlerts }) => falseAlerts === 0)
      expect(perfect).toBe(false)
    }
  })
})
