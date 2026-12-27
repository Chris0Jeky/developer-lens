// Product #189: offline evidence study, not an additional input or enforcement surface.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { MethodTrialViewSchema } from '../shared/methodTrialView.js'

export async function runAlertStudy() {
  const base = new URL('../research-contracts/method-trial-view/v1/', import.meta.url)
  const read = async (name: string) => JSON.parse(await readFile(new URL(name, base), 'utf8'))
  const validate = new Ajv2020({ strict: true }).compile(await read('schema.json'))
  const raw = await read('wbc1.fixture.json')
  if (!validate(raw)) throw new Error('Committed fixture failed transport validation')
  const fixture = MethodTrialViewSchema.parse(raw)
  const methods = ['baseline', 'candidate'] as const
  let weeks = 0, alerts = 0, unsupported = 0
  for (const scenario of fixture.representative_cases) for (const point of scenario.points) {
    weeks++
    for (const method of methods) {
      if (!point[method].alert) continue
      alerts++
      const reading = method === 'baseline' ? point.baseline.score : point.candidate.probability
      if (point.observed.state !== 'observed' || reading.status !== 'measured' || point[method].threshold.status !== 'measured') unsupported++
    }
  }

  const index = fixture.representative_cases[0].points.findIndex(p => p.observed.state === 'observed')
  if (index < 0) throw new Error('An observed control week is required')
  const measurement = (present: boolean) => present
    ? { status: 'measured' as const, value: 0 }
    : { status: 'unavailable' as const, reason: 'not_measured' as const }
  const rows = []
  for (const method of methods) for (const alert of [false, true]) {
    for (const reading of [false, true]) for (const threshold of [false, true]) {
      const sample = structuredClone(fixture)
      const point = sample.representative_cases[0].points[index]
      point[method].alert = alert
      point[method].threshold = measurement(threshold)
      if (method === 'baseline') point.baseline.score = measurement(reading)
      else point.candidate.probability = measurement(reading)
      rows.push({ method, alert, reading, threshold, expected: !alert || (reading && threshold),
        runtime: MethodTrialViewSchema.safeParse(sample).success, transport: validate(sample) === true })
    }
  }
  return { fixture: { weeks, alerts, unsupported }, rows }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = await runAlertStudy()
  console.log(JSON.stringify(report, null, 2))
  if (report.fixture.unsupported) process.exitCode = 1
}
