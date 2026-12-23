import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'vitest'
import { analyzeDataset } from './analytics.js'
import { createDemoDataset } from './demo.js'
import { collectLocalGit, dedupeByIdentity } from './localGit.js'
import { parseV1Dataset } from './storage/migrateV1.js'

const email = 'invented@example.invalid'
const window = ['2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z'] as const

async function fixture(run: (root: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'lens-identity-'))
  try { await run(root) } finally { rmSync(root, { recursive: true, force: true }) }
}
function repository(parent: string, name: string, message = name): string {
  const path = join(parent, name)
  mkdirSync(path, { recursive: true })
  execFileSync('git', ['-c', 'init.templateDir=', 'init', '--quiet', path])
  const hooks = join(path, '.git', 'empty-hooks')
  mkdirSync(hooks)
  execFileSync('git', ['-C', path, '-c', `core.hooksPath=${hooks}`, '-c', 'commit.gpgsign=false',
    'commit', '--quiet', '--allow-empty', '-m', `test: invented ${message}`], {
    env: { ...process.env, GIT_AUTHOR_NAME: 'Invented', GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: 'Invented', GIT_COMMITTER_EMAIL: email,
      GIT_AUTHOR_DATE: '2026-01-10T12:00:00Z', GIT_COMMITTER_DATE: '2026-01-10T12:00:00Z' },
  })
  return path
}
function head(path: string): string {
  return execFileSync('git', ['-C', path, 'rev-parse', 'HEAD']).toString().trim()
}
function caseSensitive(root: string): boolean {
  mkdirSync(join(root, 'probe'))
  return !existsSync(join(root, 'PROBE'))
}

describe('discovery identity is the filesystem identity (#410)', () => {
  // Simulated filesystems: an inode table keyed by the exact path string.
  const entries = [
    { topLevel: '/work/Repo', commonDirectory: '/work/Repo/.git' },
    { topLevel: '/work/repo', commonDirectory: '/work/repo/.git' },
  ]
  it('keeps Repo and repo apart when the filesystem says they are different directories', async () => {
    const inodes: Record<string, string> = { '/work/Repo/.git': 'dev1:10', '/work/repo/.git': 'dev1:11' }
    assert.deepEqual(await dedupeByIdentity(entries, async (dir) => inodes[dir]), ['/work/Repo', '/work/repo'])
  })
  it('still dedupes Windows-style case-insensitive spellings of one directory', async () => {
    const same = [
      { topLevel: 'C:/Work/Repo', commonDirectory: 'C:/Work/Repo/.git' },
      { topLevel: 'c:/work/repo', commonDirectory: 'c:/work/repo/.git' },
    ]
    assert.equal((await dedupeByIdentity(same, async () => 'dev1:10')).length, 1)
  })
  it('falls back to the case-folded path when the filesystem gives no identity', async () => {
    const failing = async () => { throw new Error('no stat') }
    assert.equal((await dedupeByIdentity(entries, failing)).length, 1)
  })
  it('orders distinct identities by common directory, independent of discovery order', async () => {
    const inodes: Record<string, string> = { '/work/Repo/.git': 'a', '/work/repo/.git': 'b' }
    const identify = async (dir: string) => inodes[dir]
    for (const order of [entries, [...entries].reverse()]) {
      assert.deepEqual(await dedupeByIdentity(order, identify), ['/work/Repo', '/work/repo'])
    }
  })
  it('keeps the last discovered checkout for a shared common-directory identity', async () => {
    const shared = [
      { topLevel: '/work/main', commonDirectory: '/work/main/.git' },
      { topLevel: '/work/linked', commonDirectory: '/work/main/.git' },
    ]
    const identify = async () => 'dev1:10'
    assert.deepEqual(await dedupeByIdentity(shared, identify), ['/work/linked'])
    assert.deepEqual(await dedupeByIdentity([...shared].reverse(), identify), ['/work/main'])
  })
  it('dedupes the real filesystem: repeated roots and a linked worktree are one repository', () => fixture(async (root) => {
    const main = repository(root, 'main')
    execFileSync('git', ['-C', main, 'worktree', 'add', '--quiet', '--detach', join(root, 'linked')])
    // Walking root discovers linked then main; visiting main first makes linked the last new candidate.
    for (const [roots, survivor] of [
      [[root, root, main], 'main'],
      [[main, root, root], 'linked'],
    ] as const) {
      const result = await collectLocalGit([...roots], ...window, { emails: [email] })
      assert.deepEqual(result.repositories.map(({ id }) => id), [`local:${survivor}`])
      assert.equal(result.repositories[0]?.name, survivor)
      assert.equal(result.commits.length, 1)
      assert.equal(result.commits[0]?.sha, head(main))
      assert.equal(result.warnings.length, 0)
      assert.equal(result.coverage.status, 'complete')
    }
  }))
})

describe('same-named repositories without a remote stay separate (#410)', () => {
  const collect = (roots: string[]) => collectLocalGit(roots, ...window, { emails: [email] })
  it('keeps both, the first under the plain id and the next under a suffix', () => fixture(async (root) => {
    const a = repository(join(root, 'a'), 'app', 'first')
    const b = repository(join(root, 'b'), 'app', 'second')
    const forward = await collect([a, b])
    const reverse = await collect([b, a])
    for (const result of [forward, reverse]) {
      // Ordered by common directory, so a/ keeps the plain id whichever way the roots are given.
      assert.deepEqual(result.repositories.map(({ id, nameWithOwner, name }) => [id, nameWithOwner, name]), [
        ['local:app', 'app', 'app'],
        ['local:app#2', 'app#2', 'app#2'],
      ])
      assert.deepEqual(result.commits.map(({ repository: name, sha }) => [name, sha]), [
        ['app', head(a)],
        ['app#2', head(b)],
      ])
      assert.equal(result.coverage.status, 'complete')
      assert.deepEqual(result.warnings, [])
    }
  }))
  it('gives names that differ only by case different case-folded keys', () => fixture(async (root) => {
    repository(join(root, 'a'), 'Repo')
    repository(join(root, 'b'), 'repo')
    const { repositories } = await collect([root])
    assert.deepEqual(repositories.map(({ nameWithOwner }) => nameWithOwner), ['Repo', 'repo#2'])
    assert.equal(new Set(repositories.map(({ nameWithOwner }) => nameWithOwner.toLowerCase())).size, 2)
  }))
  it('stays two repositories through the analysis and the storage import checks', () => fixture(async (root) => {
    repository(join(root, 'a'), 'Repo')
    repository(join(root, 'b'), 'repo')
    const { commits, repositories, coverage } = await collect([root])
    const raw = { ...createDemoDataset('6m', new Date(window[1])), commits, repositories, coverage: [coverage],
      commitDaysByRepository: [], pullRequests: [], reviews: [], issues: [] }
    assert.deepEqual(
      analyzeDataset(raw).repositories.map(({ nameWithOwner, localCommits }) => [nameWithOwner, localCommits]).sort(),
      [['Repo', 1], ['repo#2', 1]],
    )
    assert.equal(parseV1Dataset(JSON.stringify(raw)).repositories.length, 2)
  }))
  it('counts folders app and app.git as two, in the analysis as in the storage import', () => fixture(async (root) => {
    repository(root, 'app', 'first')
    repository(root, 'app.git', 'second')
    const { commits, repositories, coverage } = await collect([root])
    assert.deepEqual(repositories.map(({ id }) => id).sort(), ['local:app', 'local:app.git'])
    const raw = { ...createDemoDataset('6m', new Date(window[1])), commits, repositories, coverage: [coverage],
      commitDaysByRepository: [], pullRequests: [], reviews: [], issues: [] }
    assert.equal(parseV1Dataset(JSON.stringify(raw)).repositories.length, 2)
    assert.deepEqual(
      analyzeDataset(raw).repositories.map(({ nameWithOwner, localCommits }) => [nameWithOwner, localCommits]).sort(),
      [['app', 1], ['app.git', 1]],
    )
  }))
  it('numbers a third repository and still leaves out a copy of the second', () => fixture(async (root) => {
    for (const [parent, message] of [['a', 'first'], ['b', 'second'], ['c', 'second'], ['d', 'third']]) {
      repository(join(root, parent), 'app', message)
    }
    const { repositories, commits, coverage } = await collect([root])
    assert.deepEqual(repositories.map(({ id }) => id), ['local:app', 'local:app#2', 'local:app#3'])
    assert.equal(commits.length, 3)
    assert.equal(coverage.status, 'partial')
  }))
  it('never takes the id of a folder really called app#2, even one found later', () => fixture(async (root) => {
    repository(join(root, 'a'), 'app', 'first')
    repository(join(root, 'b'), 'app', 'second')
    repository(join(root, 'c'), 'app#2', 'real name')
    const { repositories } = await collect([root])
    assert.deepEqual(repositories.map(({ id }) => id), ['local:app', 'local:app#3', 'local:app#2'])
  }))
  it.skipIf(process.platform === 'win32' || process.platform === 'darwin')(
    'keeps sibling Repo and repo on a case-sensitive filesystem',
    () => fixture(async (root) => {
      if (!caseSensitive(root)) return
      repository(root, 'Repo')
      repository(root, 'repo')
      const result = await collect([root])
      assert.deepEqual(result.repositories.map(({ id }) => id), ['local:repo', 'local:repo#2'])
      assert.equal(result.commits.length, 2)
      assert.equal(result.coverage.status, 'complete')
    }),
  )
})

describe('copies of one repository are not counted twice (#410)', () => {
  const assertOneKept = (result: Awaited<ReturnType<typeof collectLocalGit>>, id: string) => {
    assert.deepEqual(result.repositories.map((repo) => repo.id), [id])
    assert.equal(result.commits.length, 1)
    assert.equal(result.coverage.status, 'partial')
    assert.match(result.coverage.detail, /^1 explicitly selected repositories successfully inspected/)
    assert.equal(result.warnings.length, 1)
    assert.match(result.warnings[0], /^1 local repositories shared a repository identity/)
    assert.doesNotMatch(result.warnings[0], /app|invented|\\|\//)
  }
  it('excludes a same-named repository that shares a commit', () => fixture(async (root) => {
    const a = repository(join(root, 'a'), 'app')
    const b = repository(join(root, 'b'), 'app')
    assert.equal(head(a), head(b))
    assertOneKept(await collectLocalGit([root], ...window, { emails: [email] }), 'local:app')
  }))
  it('excludes a second clone of one remote, whatever the case of its address', () => fixture(async (root) => {
    for (const [parent, url] of [['a', 'https://example.invalid/Owner/App.git'], ['b', 'git@example.invalid:owner/app.git']]) {
      const path = repository(join(root, parent), 'app', parent)
      execFileSync('git', ['-C', path, 'remote', 'add', 'origin', url])
    }
    assertOneKept(await collectLocalGit([root], ...window, { emails: [email] }), 'local:owner/app')
  }))
})
