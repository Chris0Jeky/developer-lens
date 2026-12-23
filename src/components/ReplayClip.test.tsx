import { cleanup, render, screen, waitFor } from '@testing-library/react'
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
    measureText: (value: string) => ({ width: value.length * 6.6 }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
  } as Record<string, unknown>,
  { get: (target, key: string) => target[key] ?? (() => undefined), set: () => true },
)

class FakeRecorder {
  static isTypeSupported = (type: string) => type === 'video/webm'
  state = 'inactive'
  ondataavailable?: (event: { data: Blob }) => void
  onstop?: () => void
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['film']) })
    this.onstop?.()
  }
}

const open = (data: DashboardData) =>
  render(<ShareStudio context={{ kind: 'overview' }} data={data} onClose={() => undefined} open />)

describe('the replay clip', () => {
  let saved: string[]
  beforeEach(() => {
    written.length = 0
    saved = []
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
    // A second of film per frame.
    let now = 0
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => setTimeout(() => step((now += 1_000)), 0))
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
    await waitFor(() => expect(saved).toEqual(['developer-lens-6m-replay.webm']))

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
    await waitFor(() => expect(saved).toHaveLength(1))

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

  it('saves nothing when it is cancelled, when names change, or when the dialog closes', async () => {
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => setTimeout(() => step(performance.now()), 5))
    const user = userEvent.setup()
    const { unmount } = open(local)
    const start = async () => {
      const confirmed = screen.getByRole<HTMLInputElement>('checkbox', { name: /reviewed this redacted preview/i })
      if (!confirmed.checked) await user.click(confirmed)
      await user.click(screen.getByRole('button', { name: 'Record the clip' }))
    }
    await start()
    await user.click(screen.getByRole('button', { name: /^recording/i }))
    expect(await screen.findByText('Recording cancelled. Nothing was saved.')).toBeInTheDocument()
    await start()
    await user.click(screen.getByRole('button', { name: /alias every project/i }))
    expect(await screen.findByText('Recording cancelled. Nothing was saved.')).toBeInTheDocument()
    await start()
    unmount()
    await new Promise((done) => setTimeout(done, 30))
    expect(saved).toEqual([])
  })

  it('says so when the browser cannot record', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    open(publicPage)
    expect(screen.getByText(/this browser cannot record a clip/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record the clip' })).not.toBeInTheDocument()
  })
})
