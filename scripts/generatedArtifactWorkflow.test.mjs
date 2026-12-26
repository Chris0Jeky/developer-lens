import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { parse } from 'yaml'

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts
const pr = parse(readFileSync('.github/workflows/pr-gate.yml', 'utf8'))
const pages = parse(readFileSync('.github/workflows/pages.yml', 'utf8'))
const commands = (s) => s.split(' && ')

// Explicit recipes here pin contract coverage, not just the fact that a shell ran.
const generators = {
  'check:planning': 'node docs/analyser-program/taskdeck/tools/generate.mjs --check',
  'check:research-pack': 'node scripts/verifyLocalToolchain.mjs && node --import tsx scripts/generateResearchPack.ts --check',
  'check:method-trial-view': 'node scripts/verifyLocalToolchain.mjs && node --import tsx scripts/generateMethodTrialView.ts --check',
  'check:research-finding': 'node scripts/verifyLocalToolchain.mjs && node --import tsx scripts/generateResearchFinding.ts --check',
  'check:lens-projection': 'node scripts/verifyLocalToolchain.mjs && node --import tsx scripts/generateLensProjection.ts --check',
}

function assertGeneratedChecks(packageScripts) {
  const runOrder = commands(packageScripts['check:generated'])
  assert.deepEqual(runOrder, Object.keys(generators).map((name) => `npm run ${name}`))
  for (const [name, recipe] of Object.entries(generators)) {
    assert.equal(packageScripts[name], recipe, `${name} must check without writing`)
  }
  const local = commands(packageScripts.check)
  const index = local.indexOf('npm run check:generated')
  assert.ok(index >= 0 && index < local.indexOf('npm run test'), 'run generated checks before tests')
  assert.equal(local.filter((command) => command === 'npm run check:generated').length, 1)
}

function assertMandatoryStep(job, run) {
  const matching = job.steps.filter((step) => step.run === run)
  assert.equal(matching.length, 1, `one ${run} step is required`)
  assert.equal(matching[0].if, undefined)
  assert.equal(matching[0]['continue-on-error'], undefined)
  assert.equal(job['continue-on-error'], undefined)
}

describe('generated artifacts have one non-mutating proving path', () => {
  it('runs all five exact check recipes locally, in PR CI and in the main build', () => {
    assertGeneratedChecks(scripts)
    assertMandatoryStep(pr.jobs.gate, 'npm run check:generated')
    const steps = pr.jobs.gate.steps.map((step) => step.run)
    assert.ok(steps.indexOf('npm run check:generated') < steps.indexOf('npm run verify:context'),
      'fail on local generated drift before the live label lookup')
    assertMandatoryStep(pages.jobs.build, 'npm run check')
    assert.equal(pages.jobs.build.if, undefined)
  })

  it('detects a missing or mutating generator even if the aggregate exists', () => {
    for (const name of Object.keys(generators)) {
      assert.throws(() => assertGeneratedChecks({
        ...scripts,
        'check:generated': commands(scripts['check:generated']).filter((command) => command !== `npm run ${name}`).join(' && '),
      }), assert.AssertionError)
      assert.throws(() => assertGeneratedChecks({
        ...scripts,
        [name]: scripts[name].replace(' --check', ''),
      }), assert.AssertionError)
    }
  })

  it('rejects a skipped, soft-failed or omitted hosted step', () => {
    for (const mutation of [{ if: 'false' }, { 'continue-on-error': true }]) {
      assert.throws(() => assertMandatoryStep({
        steps: [{ run: 'npm run check:generated', ...mutation }],
      }, 'npm run check:generated'), assert.AssertionError)
    }
    assert.throws(() => assertMandatoryStep({ steps: [] }, 'npm run check:generated'), assert.AssertionError)
  })
})
