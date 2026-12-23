import { buildSky, TRAILING_WEEKS, type Sky } from './attentionSky'

export const LOG_FILE = 'my-git-log.txt'
/**
 * Prints dates and file paths only: no names, addresses, messages or code. A date line ends in a
 * slash, which no path in Git can, so a file named like a date line is still a file.
 */
export const LOG_COMMAND = `git -c core.quotepath=off log --since="6 months ago" --no-merges --no-show-signature --date=short --format="day %cd/" --name-only --output=../${LOG_FILE}`

/** Bytes of a file and characters of a paste; far above half a year of a busy repository. */
export const MAX_LOG_SIZE = 20_000_000
const MAX_WEEKS = 53
/** Every folder costs a number per week, so a made-up log must not ask for millions of them. */
const MAX_FOLDERS = 2_000
const MAX_DEPTH = 4
const NAME_LENGTH = 48
const DAY_MS = 86_400_000
const TOP_LEVEL = '(top level)'

/** A log carries no language colours, so neighbouring lights simply differ. */
const COLOURS = ['#6da8ff', '#f0be73', '#83cdbd', '#ff8c6b', '#b58cff', '#e8dc6a', '#5fc3e4', '#ff8ca3']

export interface LogStory {
  sky: Sky
  /** First and last day with a commit in the story, as `yyyy-mm-dd`. */
  from: string
  to: string
  commits: number
  /** Commits left out: more than a year before the last one, or dated in the future. */
  leftOut: number
}

interface Commit {
  day: number
  paths: string[]
}

const iso = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
/** Days are counted from 1 January 1970, a Thursday; weeks start on Monday. */
const mondayOf = (day: number) => day - ((((day + 3) % 7) + 7) % 7)
const weekLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function dayNumber(date: string): number | undefined {
  const time = Date.parse(`${date}T00:00:00Z`)
  // A browser may roll 31 February over into March; such a line is not a date.
  return Number.isNaN(time) || iso(time / DAY_MS) !== date ? undefined : time / DAY_MS
}

/** The folder a path counts for: its top one, or a deeper one below every folder in `opened`. */
function folderOf(path: string, opened: ReadonlySet<string>): string {
  let end = path.indexOf('/')
  if (end < 0) return TOP_LEVEL
  while (opened.has(path.slice(0, end))) {
    const next = path.indexOf('/', end + 1)
    if (next < 0) break
    end = next
  }
  return path.slice(0, end)
}

function countFolders(commits: readonly Commit[], opened: ReadonlySet<string>) {
  const folders = commits.map(({ paths }) => new Set(paths.map((path) => folderOf(path, opened))))
  const counts = new Map<string, number>()
  for (const touched of folders) for (const folder of touched) counts.set(folder, (counts.get(folder) ?? 0) + 1)
  return { folders, counts }
}

/** One folder in most commits says little, so it is shown as the folders inside it. */
function chooseFolders(commits: readonly Commit[]) {
  const opened = new Set<string>()
  let chosen = countFolders(commits, opened)
  for (let depth = 1; depth < MAX_DEPTH; depth += 1) {
    const crowded = [...chosen.counts].filter(
      ([folder, count]) => count > commits.length / 2 && folder !== TOP_LEVEL && !opened.has(folder),
    )
    if (crowded.length === 0) break
    for (const [folder] of crowded) opened.add(folder)
    const deeper = countFolders(commits, opened)
    if (deeper.counts.size > MAX_FOLDERS) break
    chosen = deeper
  }
  return chosen
}

/** Folder names come from a file nobody checked: invisible and direction-changing characters go. */
function displayName(folder: string): string {
  const name = folder.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
  return name.length > NAME_LENGTH ? `…${name.slice(1 - NAME_LENGTH)}` : name || '(no name)'
}

/** Git writes UTF-8; a Windows shell that redirects the output may turn it into UTF-16. */
export function decodeLog(bytes: Uint8Array): string {
  const littleEndian = bytes[0] === 0xff && bytes[1] === 0xfe
  const bigEndian = bytes[0] === 0xfe && bytes[1] === 0xff
  return new TextDecoder(littleEndian ? 'utf-16le' : bigEndian ? 'utf-16be' : 'utf-8').decode(bytes)
}

/** Reads the output of `LOG_COMMAND`. Throws an Error whose message is meant for the visitor. */
export function readGitLog(text: string, today = new Date()): LogStory {
  if (text.length > MAX_LOG_SIZE) throw new Error('That log is larger than 20 MB. Ask for a shorter time with --since.')
  if (text.includes('\0')) throw new Error('That is not a text file. Choose the file the command wrote.')

  const all: Commit[] = []
  let current: Commit | undefined
  for (const line of text.split(/\r?\n/u)) {
    const date = /^day (\d{4}-\d\d-\d\d)\/$/u.exec(line)
    if (date) {
      const day = dayNumber(date[1])
      current = day === undefined ? undefined : { day, paths: [] }
      if (current) all.push(current)
      // Git quotes a path that holds a quote or a backslash; its folder is the same folder.
    } else if (line) current?.paths.push(line.replace(/^"/u, ''))
  }
  const touching = all.filter(({ paths }) => paths.length > 0)
  if (touching.length === 0) {
    throw new Error('No commits were found in the form the command writes. Copy the command and run it as it is.')
  }

  // Time zones can put an honest commit one day ahead; a clock set further ahead is left out.
  const tomorrow = Math.floor(today.getTime() / DAY_MS) + 1
  const past = touching.filter(({ day }) => day <= tomorrow)
  if (past.length === 0) throw new Error('Every commit in that log is dated in the future.')
  const lastDay = past.reduce((latest, { day }) => Math.max(latest, day), -Infinity)
  const lastWeek = mondayOf(lastDay)
  const commits = past.filter(({ day }) => day >= lastWeek - (MAX_WEEKS - 1) * 7)
  const firstDay = commits.reduce((earliest, { day }) => Math.min(earliest, day), Infinity)
  const firstWeek = mondayOf(firstDay)
  const weekCount = (lastWeek - firstWeek) / 7 + 1
  if (weekCount <= TRAILING_WEEKS) {
    throw new Error('That log covers fewer than five weeks, which is too short for a story. Try a longer --since.')
  }

  const { folders, counts } = chooseFolders(commits)
  if (counts.size > MAX_FOLDERS) {
    throw new Error(`That log touches more than ${MAX_FOLDERS} top folders, more than this page can draw.`)
  }
  const totals = Array<number>(weekCount).fill(0)
  const weights = new Map([...counts.keys()].map((folder) => [folder, Array<number>(weekCount).fill(0)]))
  commits.forEach(({ day }, index) => {
    const week = (mondayOf(day) - firstWeek) / 7
    totals[week] += 1
    for (const folder of folders[index]) weights.get(folder)![week] += 1
  })

  const sky = buildSky(
    [...counts]
      .sort((a, b) => b[1] - a[1])
      .map(([folder], index) => ({
        key: `folder-${index + 1}`,
        displayName: displayName(folder),
        isPrivate: false,
        languageColor: COLOURS[index % COLOURS.length],
        weeklyAttention: weights.get(folder),
      })),
    totals.map((total, index) => {
      const week = firstWeek + index * 7
      return { week: iso(week), label: weekLabel.format(week * DAY_MS), total }
    }),
  )!
  return { sky, from: iso(firstDay), to: iso(lastDay), commits: commits.length, leftOut: touching.length - commits.length }
}
