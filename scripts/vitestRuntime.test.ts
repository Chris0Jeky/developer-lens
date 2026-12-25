import { expect, test } from 'vitest'

test('non-UI tests run in real Node, without jsdom browser globals', () => {
  expect('document' in globalThis).toBe(false)
  expect('window' in globalThis).toBe(false)
  expect(process.release.name).toBe('node')
})
