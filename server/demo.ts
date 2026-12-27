import { addDays, differenceInCalendarDays, formatISO, subMonths } from 'date-fns'
import { COLLECTION_WARNINGS } from './collectionWarnings.js'
import type { RangeKey, RawDataset } from '../shared/types.js'
import { classifyCommit } from './github.js'

function seeded(index: number): number {
  const value = Math.sin(index * 9187.13) * 43758.5453
  return value - Math.floor(value)
}

const DEMO_REPOSITORIES = [
  {
    name: 'prism-core',
    description: 'A systems-focused foundation for trustworthy workflows.',
    language: 'TypeScript',
    color: '#6ea8fe',
    topics: ['agents', 'systems'],
  },
  {
    name: 'signal-garden',
    description: 'Experimental tooling for patterns, evidence, and reflection.',
    language: 'Python',
    color: '#55b4d4',
    topics: ['research', 'data'],
  },
  {
    name: 'orbit-cli',
    description: 'A fast local command line for repeatable operations.',
    language: 'Rust',
    color: '#f2845c',
    topics: ['cli', 'devtools'],
  },
  {
    name: 'quiet-infra',
    description: 'The maintenance layer that makes everything else possible.',
    language: 'PowerShell',
    color: '#61a7ef',
    topics: ['reliability', 'automation'],
  },
  {
    name: 'release-weaver',
    description: 'Release intelligence and evidence across a portfolio of services.',
    language: 'Go',
    color: '#00add8',
    topics: ['release', 'observability'],
  },
  {
    name: 'docs-atlas',
    description: 'Living technical maps that connect decisions to implementation.',
    language: 'MDX',
    color: '#fcb32c',
    topics: ['documentation', 'knowledge'],
  },
  {
    name: 'relay-api',
    description: 'A compact event relay built around explicit contracts.',
    language: 'Kotlin',
    color: '#a97bff',
    topics: ['api', 'events'],
  },
  {
    name: 'sandbox-lab',
    description: 'A deliberately small proving ground for risky ideas.',
    language: 'JavaScript',
    color: '#f1e05a',
    topics: ['experiments', 'prototypes'],
  },
] as const

/**
 * Relative attention a year ago, six months ago and now. The six-month window reads the last two,
 * so both ranges tell the same recent story.
 */
const ATTENTION: Readonly<
  Record<
    (typeof DEMO_REPOSITORIES)[number]['name'],
    readonly [yearAgo: number, sixMonthsAgo: number, now: number]
  >
> = {
  'prism-core': [0, 8, 9],
  'signal-garden': [10, 1, 1.5],
  'orbit-cli': [2, 5, 0.5],
  'quiet-infra': [1.5, 2, 2],
  'release-weaver': [0, 1.5, 1.5],
  'docs-atlas': [0.5, 1, 1.5],
  'relay-api': [0, 0, 5],
  'sandbox-lab': [5, 2, 0.5],
}

/**
 * `story` moves attention between projects. `even` is the flat spread the published
 * lens-projection v1 fixture was generated from; its consumers rely on those bytes.
 */
export type DemoSpread = 'story' | 'even'

/** Picks the repository of an event at `year` (0 is a year ago, 1 is now) from a 0-to-1 draw. */
function repositoryByAttention(year: number, draw: number): string {
  const half = year < 0.5 ? 0 : 1
  const progress = year * 2 - half
  const weights = DEMO_REPOSITORIES.map(({ name }) => {
    const start = ATTENTION[name][half]
    const end = ATTENTION[name][half + 1]
    return { name, weight: start + (end - start) * progress }
  })
  let remaining = draw * weights.reduce((sum, { weight }) => sum + weight, 0)
  for (const { name, weight } of weights) {
    remaining -= weight
    if (remaining < 0) return name
  }
  return weights[0].name
}

export function createDemoDataset(
  range: RangeKey,
  now: Date = new Date(),
  spread: DemoSpread = 'story',
): RawDataset {
  const months = range === '6m' ? 6 : 12
  const toDate = new Date(now.getTime())
  const fromDate = subMonths(toDate, months)
  const from = formatISO(fromDate)
  const to = formatISO(toDate)
  const contributionCalendar: Array<{ date: string; count: number }> = []
  const commitDaysByRepository: RawDataset['commitDaysByRepository'] = []
  const repos = DEMO_REPOSITORIES.map((repository) => repository.name)
  const commits: RawDataset['commits'] = []
  // The loop advances local dates; an autumn clock change does not add a calendar day.
  const totalDays = differenceInCalendarDays(toDate, fromDate)
  let contributionTotal = 0
  const pickRepository = (progress: number, draw: number, evenIndex: number) =>
    spread === 'even'
      ? repos[evenIndex % repos.length]
      : repositoryByAttention(range === '6m' ? 0.5 + progress / 2 : progress, draw)

  for (let index = 0; index <= totalDays; index += 1) {
    const date = addDays(fromDate, index)
    const weekday = date.getDay()
    const wave = Math.sin(index / 19) * 0.9 + Math.sin(index / 47) * 0.7
    const active = weekday !== 0 && seeded(index) + wave * 0.1 > 0.46
    const count = active ? 1 + Math.floor(seeded(index + 99) * 7) : 0
    const dateString = formatISO(date, { representation: 'date' })
    contributionCalendar.push({ date: dateString, count })
    contributionTotal += count
    if (count === 0) continue
    const draw = seeded(index + 31)
    const repo = pickRepository(index / totalDays, draw, Math.floor(draw * repos.length))
    const commitCount = Math.max(1, Math.floor(count * 0.68))
    commitDaysByRepository.push({
      repository: `local/${repo}`,
      date: dateString,
      count: commitCount,
    })
    for (let commitIndex = 0; commitIndex < commitCount; commitIndex += 1) {
      const messages = [
        'feat: compose the next signal layer',
        'fix: guard the refresh boundary',
        'test: prove the replay path',
        'docs: map the operational model',
        'refactor: clarify the event pipeline',
        'chore: align release configuration',
      ]
      const message = messages[(index + commitIndex) % messages.length]
      commits.push({
        sha: `demo-${index}-${commitIndex}`,
        repository: `local/${repo}`,
        occurredAt: `${dateString}T12:00:00Z`,
        source: 'github',
        additions: 40 + Math.floor(seeded(index * 3 + commitIndex) * 560),
        deletions: 8 + Math.floor(seeded(index * 5 + commitIndex + 7) * 180),
        features: classifyCommit(message),
      })
    }
  }

  const pullRequestCount = range === '6m' ? 24 : 47
  const pullRequests = Array.from({ length: pullRequestCount }, (_, index) => {
    const progress = index / pullRequestCount
    const created = addDays(fromDate, Math.floor(progress * totalDays))
    const merged = addDays(created, 1 + Math.floor(seeded(index + 17) * 8))
    const repository = `local/${pickRepository(progress, seeded(index + 211), index)}`
    return {
      id: `demo-pr-${index}`,
      repository,
      number: 100 + index,
      title: [
        'Shape the signal pipeline',
        'Close the replay gap',
        'Refine private data boundaries',
        'Make the release path observable',
      ][index % 4],
      createdAt: formatISO(created),
      mergedAt: index % 8 === 0 ? undefined : formatISO(merged),
      state: index % 8 === 0 ? 'OPEN' : 'MERGED',
      isDraft: false,
      additions: 80 + Math.floor(seeded(index) * 680),
      deletions: 20 + Math.floor(seeded(index + 4) * 240),
      changedFiles: 2 + Math.floor(seeded(index + 8) * 18),
      comments: Math.floor(seeded(index + 2) * 7),
      reviews: 1 + Math.floor(seeded(index + 3) * 4),
    }
  })

  const reviewCount = range === '6m' ? 38 : 72
  const reviews = Array.from({ length: reviewCount }, (_, index) => ({
    id: `demo-review-${index}`,
    repository: `local/${pickRepository(index / reviewCount, seeded(index + 401), index + 1)}`,
    occurredAt: formatISO(addDays(fromDate, Math.floor((index / reviewCount) * totalDays))),
  }))

  const issueCount = range === '6m' ? 11 : 21

  return {
    schemaVersion: 1,
    range,
    from,
    to,
    collectedAt: now.toISOString(),
    subject: {
      login: 'demo-builder',
      name: 'Your development story',
    },
    contributionCalendar,
    contributionTotal,
    restrictedContributions: 0,
    repositories: DEMO_REPOSITORIES.map((repository, index) => ({
      id: `demo-repo-${index}`,
      nameWithOwner: `local/${repository.name}`,
      name: repository.name,
      description: repository.description,
      isPrivate: index % 3 === 0,
      isArchived: false,
      isFork: false,
      primaryLanguage: {
        name: repository.language,
        color: repository.color,
      },
      languages: [
        {
          name: repository.language,
          color: repository.color,
          size: 80,
        },
        { name: 'Shell', color: '#7de5ac', size: 20 },
      ],
      topics: [...repository.topics],
    })),
    commits,
    commitDaysByRepository,
    pullRequests,
    reviews,
    issues: Array.from({ length: issueCount }, (_, index) => ({
      id: `demo-issue-${index}`,
      repository: `local/${pickRepository(index / issueCount, seeded(index + 601), index)}`,
      occurredAt: formatISO(addDays(fromDate, Math.floor((index / issueCount) * totalDays))),
    })),
    coverage: [
      {
        id: 'demo',
        label: 'Illustrative data',
        status: 'complete',
        detail: 'Synthetic activity used until a private local collection is generated.',
        itemCount: contributionTotal,
      },
      {
        id: 'local-git',
        label: 'Local Git enrichment',
        status: 'unavailable',
        detail: 'Demo mode does not inspect the filesystem.',
      },
    ],
    warnings: [COLLECTION_WARNINGS.demoIllustrativeData()],
  }
}
