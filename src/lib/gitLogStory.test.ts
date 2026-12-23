import { describe, expect, it } from 'vitest'
import { decodeLog, LOG_COMMAND, MAX_LOG_SIZE, readGitLog } from './gitLogStory'

const TODAY = new Date('2026-12-23T12:00:00Z')
const DAY = 86_400_000
/** One commit per entry: how many weeks ago, and the files it touched. */
const log = (commits: Array<[weeksAgo: number, ...paths: string[]]>) =>
  commits
    .map(([weeks, ...paths]) => `day ${new Date(TODAY.getTime() - weeks * 7 * DAY).toISOString().slice(0, 10)}/\n\n${paths.join('\n')}\n`)
    .join('')
const names = (text: string) => readGitLog(text, TODAY).sky.lights.map(({ name }) => name)

describe('a visitor’s own Git log', () => {
  it('asks Git for dates and paths, never for people, messages or code', () => {
    const asked = LOG_COMMAND.match(/%[a-zA-Z]+/gu)
    expect(asked).toEqual(['%cd'])
    expect(LOG_COMMAND).not.toMatch(/-p\b|--patch|--stat|--author/u)
    // With `log.showSignature` set, Git would print the signer's name and address.
    expect(LOG_COMMAND).toContain('--no-show-signature')
  })

  it('counts a commit once for every folder it touches, week by week', () => {
    const story = readGitLog(log([[5, 'docs/a.md', 'docs/b.md', 'app/x.ts'], [2, 'lib/y.ts'], [0, 'docs/c.md', 'README.md']]), TODAY)
    expect(story).toMatchObject({ commits: 3, leftOut: 0, from: '2026-11-18', to: '2026-12-23' })
    expect(story.sky.weeks.map(({ total }) => total)).toEqual([1, 0, 0, 1, 0, 1])
    expect(story.sky.weeks[0]).toMatchObject({ week: '2026-11-16', label: '16 Nov' })
    expect(Object.fromEntries(story.sky.lights.map(({ name, weights }) => [name, weights]))).toEqual({
      docs: [1, 0, 0, 0, 0, 1],
      app: [1, 0, 0, 0, 0, 0],
      lib: [0, 0, 0, 1, 0, 0],
      '(top level)': [0, 0, 0, 0, 0, 1],
    })
  })

  it('opens a folder that is in most commits, and keeps its own files apart', () => {
    expect(names(log([[5, 'src/ui/a.ts'], [3, 'src/api/b.ts'], [1, 'src/main.ts'], [0, 'docs/c.md']])).sort()).toEqual([
      'docs',
      'src',
      'src/api',
      'src/ui',
    ])
  })

  it('counts a path Git had to quote for the same folder', () => {
    expect(names(log([[5, 'a/x', 'b/x'], [3, '"a/say \\"hi\\".md"'], [0, 'b/x']])).sort()).toEqual(['a', 'b'])
  })

  it('takes a file named like a date line for a file', () => {
    const story = readGitLog(log([[5, 'day 2026-01-01', 'a/x'], [0, 'b/x']]), TODAY)
    expect(story).toMatchObject({ commits: 2, leftOut: 0, from: '2026-11-18' })
    expect(story.sky.lights.map(({ name }) => name).sort()).toEqual(['(top level)', 'a', 'b'])
  })

  it('leaves out dates that do not exist, lie in the future, or are over a year older than the last', () => {
    const story = readGitLog(
      `${log([[80, 'old/a'], [5, 'a/x'], [0, 'b/x']])}day 9999-12-31/\n\nfuture/x\nday 2026-02-31/\n\nnever/x\n`,
      TODAY,
    )
    expect(story.sky.lights.map(({ name }) => name)).toEqual(['a', 'b'])
    expect(story).toMatchObject({ commits: 2, leftOut: 2 })
    expect(story.sky.weeks).toHaveLength(6)
  })

  it('reads the UTF-16 file an older Windows shell writes', () => {
    const text = log([[5, 'a/x'], [0, 'é/x']])
    const bytes = new Uint8Array(2 + text.length * 2)
    bytes.set([0xff, 0xfe])
    for (let index = 0; index < text.length; index += 1) {
      bytes[2 + index * 2] = text.charCodeAt(index) & 0xff
      bytes[3 + index * 2] = text.charCodeAt(index) >> 8
    }
    expect(names(decodeLog(bytes))).toEqual(['a', 'é'])
    expect(names(decodeLog(new TextEncoder().encode(text)))).toEqual(['a', 'é'])
  })

  it.each([
    ['nothing', '', /no commits were found/i],
    ['an ordinary git log', 'commit 1f2e\nAuthor: A Person <a@example.test>\nDate: Mon\n\n    A message\n', /no commits were found/i],
    ['a binary file', `${log([[5, 'a/x']])}\0`, /not a text file/i],
    ['too much text', 'x'.repeat(MAX_LOG_SIZE + 1), /larger than 20 MB/i],
    ['four weeks', log([[3, 'a/x'], [0, 'a/y']]), /fewer than five weeks/i],
    ['only future dates', 'day 9999-12-31/\n\na/x\n', /in the future/i],
    ['thousands of folders', log([[5, 'a/x'], [0, ...Array.from({ length: 2_001 }, (_, index) => `f${index}/x`)]]), /more than 2000/i],
  ])('refuses %s and says why', (_, text, reason) => {
    expect(() => readGitLog(text, TODAY)).toThrow(reason)
  })

  it('treats names as text: no invisible or direction-changing characters, no endless ones', () => {
    const seen = names(
      log([
        [5, '\u202Egnp.exe\u200B/x', '__proto__/x', 'constructor/x'],
        [2, `${'long'.repeat(50)}/x`, '\u0007/x'],
        [0, '<img src=x onerror=alert(1)>/x', '"quo\\"ted/x'],
      ]),
    )
    expect(seen).toContain('gnp.exe')
    expect(seen).toContain('__proto__')
    expect(seen).toContain('constructor')
    expect(seen).toContain('(no name)')
    expect(seen).toContain('<img src=x onerror=alert(1)>')
    expect(Math.max(...seen.map((name) => name.length))).toBe(48)
    expect(seen.join('')).not.toMatch(/\p{C}/u)
  })

  it('reads a log at the size limit in a few seconds, even with absurd paths', () => {
    const deep = 'a/'.repeat(1_000_000)
    const wide = Array.from({ length: 300_000 }, (_, index) => `d${index % 900}/f${index}`).join('\n')
    const started = performance.now()
    expect(readGitLog(`${log([[5, 'a/x'], [0, deep]])}\n${wide}`, TODAY).commits).toBe(2)
    expect(performance.now() - started).toBeLessThan(5_000)
  })
})
