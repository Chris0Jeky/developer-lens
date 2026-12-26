import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const styles = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.css'))
  .map((file) => ({ file, css: readFileSync(join('src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '') }))

// The pages have one look each, night or paper, whatever the reader's system is set to. A rule for a light system
// once turned only the cards of one page white, under text that stayed white. scripts/pagesSmoke.mjs looks at the
// painted colours; this keeps the cause out without a browser.
it('has no style that follows the light or dark setting of the reader’s system', () => {
  expect(styles.length).toBeGreaterThan(5)
  expect(styles.filter(({ css }) => css.includes('prefers-color-scheme')).map(({ file }) => file)).toEqual([])
})

it('gives every heading painted through its letters room for the tail of a "g"', () => {
  const painted = styles.flatMap(({ css }) => css.match(/[^{}]*\{[^{}]*-webkit-background-clip: text[^{}]*\}/gu) ?? [])
  expect(painted.length).toBeGreaterThan(0)
  for (const rule of painted) expect(rule).toMatch(/padding-bottom: 0\.\d+em/u)
})
