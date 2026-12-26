import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { requireInventedData } from './pagesSmoke.mjs'

it('checks the local app only while it shows invented data', async () => {
  const page = (mode) => ({ poll: vi.fn(async () => {}), evaluate: vi.fn(async () => mode) })
  await expect(requireInventedData(page('demo'))).resolves.toBeUndefined()
  for (const mode of ['private', 'unknown', undefined]) {
    await expect(requireInventedData(page(mode))).rejects.toThrow('nothing was checked or pictured')
  }
})

// The page check stands in for the usage button, and src/rooms/rooms.css moves it by class name. Both would go on
// passing if a new SDK drew it another way, so this fails first.
it('still knows how the pinned SDK draws its button and panel', () => {
  const sdk = readFileSync('observatory/pulseboard.js', 'utf8')
  expect(sdk).toMatch(/'pb-pill'[\s\S]{0,250}position: 'fixed', left: '12px', bottom: '12px'/u)
  expect(sdk).toMatch(/'pb-panel'[\s\S]{0,250}position: 'fixed', left: '12px', bottom: '48px'/u)
  const styles = readFileSync('src/rooms/rooms.css', 'utf8')
  for (const name of ['pb-pill', 'pb-panel']) expect(styles.match(new RegExp(`\\.${name} \\{ bottom: \\d+px !important`, 'gu'))).toHaveLength(2)
})
