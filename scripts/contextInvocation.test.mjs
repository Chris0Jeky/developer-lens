import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('keeps all four one-shot context checks guarded, ordered, and independent of CLI IPC', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts
  expect(scripts['verify:context'].split(' && ')).toEqual([
    'node scripts/verifyLocalToolchain.mjs',
    ...['verifyGovernorPolicy', 'verifyCurrentStateFenceContract', 'verifyIssueTemplates', 'verifyProjectContext']
      .map(name => `node --import tsx scripts/${name}.ts`),
  ])
})
