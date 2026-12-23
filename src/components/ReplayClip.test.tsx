import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardData } from '../../shared/types'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { ShareStudio } from './ShareStudio'

const sample = analyzeDataset(createDemoDataset('6m'))
const publicPage = { ...sample, meta: { ...sample.meta, privacy: 'public-demo' as const } }
const local: DashboardData = {
  ...sample,
  meta: { ...sample.meta, mode: 'private', privacy: 'local-only' },
  repositories: sample.repositories.map((repository, index) => ({
    ...repository,
    displayName: index % 2 ? `secret-${index}` : `open-${index}`,
    isPrivate: index % 2 === 1,
  })),
}
const names = (kind: 'secret' | 'open') =>
  local.repositories.map(({ displayName }) => displayName).filter((name) => name.startsWith(kind))

/** Everything written on the canvas since the last clear. */
const written: string[] = []
const context = new Proxy(
  {
    fillText: (value: string) => written.push(value),
    measureText: (value: string) => ({ width: value.length * 9 }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
  } as Record<string, unknown>,
  { get: (target, key: string) => target[key] ?? (() => undefined), set: () => true },
)

class FakeRecorder {
  static last: FakeRecorder
  /** Holds the finished file back, as a browser does for a moment. */
  static slow = false
  static isTypeSupported = (type: string) => type === 'video/webm'
  state = 'inactive'
  ondataavailable?: (event: { data: Blob }) => void
  onstop?: () => void
  onerror?: () => void
  start() {
    FakeRecorder.last = this
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    if (!FakeRecorder.slow) this.finish()
  }
  finish() {
    this.ondataavailable?.({ data: new Blob(['film']) })
    this.onstop?.()
  }
}

const open = (data: DashboardData) =>
  render(<ShareStudio context={{ kind: 'overview' }} data={data} onClose={() => undefined} open />)

describe('the replay clip', () => {
  let saved: string[]
  let now: number
  let pending: FrameRequestCallback | undefined
  /** Lets the film run, half a second per frame. */
  const run = (seconds: number) =>
    act(async () => {
      for (let frame = 0; frame < seconds * 2; frame += 1) {
        const step = pending
        pending = undefined
        step?.((now += 500))
        await Promise.resolve()
      }
    })
  beforeEach(() => {
    written.length = 0
    saved = []
    FakeRecorder.slow = false
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ getTracks: () => [{ stop: () => undefined }] }),
    })
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:clip', revokeObjectURL: () => undefined }))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    now = 0
    pending = undefined
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => {
      pending = step
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', () => (pending = undefined))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream
  })

  it('says on every frame of the public page that it is a sample', async () => {
    const user = userEvent.setup()
    open(publicPage)
    written.length = 0
    await user.click(screen.getByRole('button', { name: 'Record the clip' }))
    await run(15)
    expect(saved).toEqual(['developer-lens-6m-replay.webm'])

    const weeks = publicPage.weekly.length
    const frames = written.filter((text) => text === 'Where did the attention go?').length
    expect(frames).toBeGreaterThan(10)
    expect(written.filter((text) => text === 'This is a sample: every project in it is invented.')).toHaveLength(frames)
    expect(written).toContain(`Week 1 of ${weeks}`)
    expect(written).toContain(`Week ${weeks} of ${weeks}`)
    expect(screen.getByText('Clip saved as WEBM. Nothing was uploaded.')).toBeInTheDocument()
  })

  it('keeps private names and every date out of a local clip, and waits for the confirmation', async () => {
    const user = userEvent.setup()
    open(local)
    const button = () => screen.getByRole('button', { name: 'Record the clip' })
    expect(button()).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: /reviewed this redacted preview/i }))
    await user.click(button())
    await run(15)
    expect(saved).toHaveLength(1)

    const all = `${written.join('\n')}\n${screen.getByRole('img', { name: /last frame of the clip/i }).getAttribute('aria-label')}`
    for (const name of names('secret')) expect(all).not.toContain(name)
    expect(names('open').some((name) => all.includes(name))).toBe(true)
    expect(written).toContain('Names of private projects are replaced by invented ones.')
    for (const { label, week } of local.weekly) {
      expect(all).not.toContain(label)
      expect(all).not.toContain(week)
    }

    written.length = 0
    await user.click(screen.getByRole('button', { name: /alias every project/i }))
    expect(button()).toBeDisabled()
    for (const name of [...names('secret'), ...names('open')]) expect(written.join('\n')).not.toContain(name)
    expect(written).toContain('Every project name is replaced by an invented one.')
  })

  const cancelled = 'Recording cancelled. Nothing was saved.'
  it.each<[string, string | RegExp | undefined, () => void]>([
    ['cancelled', cancelled, () => screen.getByRole('button', { name: /^recording/i }).click()],
    ['given other names', cancelled, () => screen.getByRole('button', { name: /alias every project/i }).click()],
    ['no longer confirmed', cancelled, () => screen.getByRole('checkbox', { name: /reviewed this/i }).click()],
    ['closed', undefined, () => cleanup()],
    [
      'in a hidden tab',
      /this tab was hidden/,
      () => {
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
        document.dispatchEvent(new Event('visibilitychange'))
      },
    ],
    ['stopped by a recorder error', 'This browser stopped the recording.', () => FakeRecorder.last.onerror?.()],
    ['ended early by the browser', 'This browser stopped the recording.', () => FakeRecorder.last.stop()],
  ])('saves nothing when the recording is %s', async (_, message, stop) => {
    const user = userEvent.setup()
    open(local)
    await user.click(screen.getByRole('checkbox', { name: /reviewed this redacted preview/i }))
    await user.click(screen.getByRole('button', { name: 'Record the clip' }))
    await run(3)
    expect(screen.getByRole('button', { name: /^recording/i })).toBeInTheDocument()
    await act(async () => stop())
    await run(15)
    expect(saved).toEqual([])
    expect(FakeRecorder.last.state).toBe('inactive')
    if (!message) return
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record the clip' })).toBeInTheDocument()
  })

  it('saves nothing when the confirmation is withdrawn while the file is being finished', async () => {
    const user = userEvent.setup()
    FakeRecorder.slow = true
    open(local)
    await user.click(screen.getByRole('checkbox', { name: /reviewed this/i }))
    await user.click(screen.getByRole('button', { name: 'Record the clip' }))
    await run(15)
    expect(FakeRecorder.last.state).toBe('inactive')
    await user.click(screen.getByRole('checkbox', { name: /reviewed this/i }))
    await act(async () => FakeRecorder.last.finish())
    expect(saved).toEqual([])
  })

  it('keeps recording when only the kind of full file changes', async () => {
    const user = userEvent.setup()
    open(publicPage)
    await user.click(screen.getByRole('button', { name: 'Record the clip' }))
    await run(3)
    await user.click(screen.getByRole('button', { name: /complete wrapped/i }))
    await run(15)
    expect(saved).toHaveLength(1)
  })

  it('cuts a long name short in the headline, so it never reaches the week number', () => {
    open({
      ...publicPage,
      repositories: publicPage.repositories.map((repository) => ({
        ...repository,
        displayName: `a-very-long-repository-name-indeed-${repository.displayName}`,
      })),
    })
    const headline = written.find((text) => text.startsWith('It ends around'))!
    const counter = written.find((text) => /^Week \d+ of/.test(text))!
    expect(headline).toContain('…')
    expect((headline.length + counter.length) * 9 + 12).toBeLessThanOrEqual(432 - 40)
  })

  it('says so when the browser cannot record', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    open(publicPage)
    expect(screen.getByText(/this browser cannot record a clip/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record the clip' })).not.toBeInTheDocument()
  })
})
