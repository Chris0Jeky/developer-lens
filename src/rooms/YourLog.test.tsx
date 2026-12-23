import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YourLog } from './YourLog'

const day = (weeksAgo: number) => new Date(Date.now() - weeksAgo * 7 * 86_400_000).toISOString().slice(0, 10)
const LOG = `day ${day(6)}/\n\nsecret-plan/a.ts\nday ${day(1)}/\n\ndocs/b.md\nday ${day(0)}/\n\n<img src=x onerror=alert(1)>/c\n`
const file = (text: string, size?: number) => {
  const made = new File([text], 'my-git-log.txt', { type: 'text/plain' })
  if (size) Object.defineProperty(made, 'size', { value: size })
  return made
}
const paste = (text: string) => fireEvent.paste(screen.getByLabelText('Paste the log'), { clipboardData: { getData: () => text } })
const map = () => screen.queryByTestId('sky-stage')

describe('the page for a visitor’s own log', () => {
  const calls: string[] = []
  beforeEach(() => {
    calls.length = 0
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'Image']) {
      vi.stubGlobal(name, vi.fn(() => calls.push(name)))
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => void calls.push('storage'))
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => void calls.push('cookie'))
    vi.stubGlobal('Pulseboard', new Proxy({}, { get: (_, name) => () => calls.push(`usage ${String(name)}`) }))
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('draws a chosen file, sends and stores nothing, and leaves the address alone', async () => {
    const address = window.location.href
    render(<YourLog />)
    await userEvent.upload(screen.getByLabelText(/choose the file/i), file(LOG))
    expect(await screen.findByTestId('sky-stage')).toHaveTextContent('secret-plan')
    expect(screen.getByText(/3 commits, read in this tab only/)).toBeInTheDocument()
    // A name is text, never markup.
    expect(screen.getByTestId('sky-stage')).toHaveTextContent('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
    for (const { href } of document.querySelectorAll('a')) expect(href).not.toMatch(/secret|docs|img/u)
    expect(window.location.href).toBe(address)
    expect(calls).toEqual([])
  })

  it('forgets the log on Clear, and when the page is left', async () => {
    render(<YourLog />)
    paste(LOG)
    expect(map()).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /clear my log/i }))
    expect(map()).toBeNull()
    expect(document.body).not.toHaveTextContent('secret-plan')

    paste(LOG)
    expect(map()).toBeInTheDocument()
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(map()).toBeNull()
  })

  it('never keeps the paste in the field', () => {
    render(<YourLog />)
    fireEvent.change(screen.getByLabelText('Paste the log'), { target: { value: 'secret words' } })
    expect(screen.getByLabelText('Paste the log')).toHaveValue('')
    expect(screen.getByRole('status')).toHaveTextContent(/no commits were found/i)
    expect(document.body).not.toHaveTextContent('secret words')
  })

  it('takes a file dropped anywhere on the page', async () => {
    render(<YourLog />)
    const drop = Object.assign(new Event('drop', { cancelable: true }), { dataTransfer: { files: [file(LOG)] } })
    await act(async () => void window.dispatchEvent(drop))
    expect(drop.defaultPrevented).toBe(true)
    expect(await screen.findByTestId('sky-stage')).toBeInTheDocument()
  })

  it('refuses a file over the limit without reading it', async () => {
    render(<YourLog />)
    const big = file(LOG, 20_000_001)
    const read = vi.spyOn(big, 'arrayBuffer')
    await userEvent.upload(screen.getByLabelText(/choose the file/i), big)
    expect(screen.getByRole('status')).toHaveTextContent(/larger than 20 MB/i)
    expect(read).not.toHaveBeenCalled()
  })

  it('shows only the newest file when an older one is read more slowly', async () => {
    render(<YourLog />)
    let finish = (_: ArrayBuffer) => {}
    const slow = file(LOG)
    vi.spyOn(slow, 'arrayBuffer').mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await userEvent.upload(screen.getByLabelText(/choose the file/i), slow)
    paste('not a log')
    await act(async () => finish(new TextEncoder().encode(LOG).buffer))
    expect(map()).toBeNull()
  })

  it('says beside the file button that collection is off', () => {
    render(<YourLog />)
    const step = screen.getByLabelText(/choose the file/i).closest('li')
    expect(step).toHaveTextContent(/usage and error collection is off on this page/i)
  })
})
