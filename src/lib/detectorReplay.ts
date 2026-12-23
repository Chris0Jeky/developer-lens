import fixtureText from '../../research-contracts/method-trial-view/v1/wbc1.fixture.json?raw'
import { MethodTrialViewSchema, type MethodTrialRepresentativeCase } from '../../shared/methodTrialView'
import { alertWeeks } from './weeklyAlarm'

export type TrialRecord = MethodTrialRepresentativeCase
export type Method = 'baseline' | 'candidate'

const CASES = MethodTrialViewSchema.parse(JSON.parse(fixtureText)).representative_cases

/** The three invented records behind the Method Trial, in the order the puzzle shows them. */
export const TRIAL_RECORDS: readonly TrialRecord[] = (
  ['instrumentation_confound', 'no_change_control', 'planted_change'] as const
).map((role) => {
  const record = CASES.find((candidate) => candidate.role === role)
  if (!record) throw new Error(`The committed trial has no ${role} record.`)
  return record
})

/** The record as a plain series; a week that was not observed stays missing. */
export function recordValues(record: TrialRecord): (number | undefined)[] {
  return record.points.map(({ observed }) => (observed.state === 'observed' ? observed.value : undefined))
}

/** An alert this soon after the planted change counts as having caught it. */
export const CATCH_WEEKS = 8

function reading(point: TrialRecord['points'][number], method: Method): number | undefined {
  const measurement = method === 'baseline' ? point.baseline.score : point.candidate.probability
  return measurement.status === 'measured' ? measurement.value : undefined
}

/** The weeks a method raises an alert when it is asked to be this sure. */
export function replayAlerts(record: TrialRecord, method: Method, threshold: number): number[] {
  return alertWeeks(record.points.map((point) => reading(point, method)), threshold)
}

export function recordedAlerts(record: TrialRecord, method: Method): number[] {
  return record.points.flatMap((point, week) => (point[method].alert ? [week] : []))
}

/** Where the record was altered when it was made, and whether the work or the instrument moved. */
export function plantedAt(record: TrialRecord): { week: number; kind: 'work' | 'instrument' } | undefined {
  const work = record.points.findIndex((point) => point.planted_marker !== 'none')
  if (work >= 0) return { week: work, kind: 'work' }
  const instrument = record.points.findIndex((point) => point.confound_marker !== 'none')
  return instrument >= 0 ? { week: instrument, kind: 'instrument' } : undefined
}

export interface AlertReading {
  caught: boolean
  /** Alerts with no change in the work behind them. */
  falseAlerts: number
}

export function readAlerts(record: TrialRecord, alerts: readonly number[]): AlertReading {
  const planted = plantedAt(record)
  const answers =
    planted?.kind === 'work'
      ? alerts.filter((week) => week >= planted.week && week <= planted.week + CATCH_WEEKS)
      : []
  return { caught: answers.length > 0, falseAlerts: alerts.length - answers.length }
}
