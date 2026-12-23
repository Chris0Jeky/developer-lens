import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { analyzeDataset } from '../server/analytics'
import { createDemoDataset } from '../server/demo'
import { payloadForSink } from '../shared/privacy'
import { V2_DEMO_INSIGHTS, V2_DEMO_PAYLOAD, V2_DEMO_REGISTRATION } from '../shared/v2Demo'
import App from './App'

// ShareStudio, WrappedExperience (#354) and the Atlas, Method Trial and V2 demo routes are
// React.lazy surfaces: their first render waits on a dynamic import that Vitest transforms on
// demand, which can exceed findBy*'s 1 s default on a loaded machine. Lookups that wait on a lazy
// surface's first render get an explicit budget.
const LAZY_SURFACE = { timeout: 8_000 }

const demo = analyzeDataset(createDemoDataset('6m'))
const publicDemo = {
  ...demo,
  meta: { ...demo.meta, privacy: 'public-demo' as const },
}

describe('Developer Lens app', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    window.localStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  it('renders the dashboard and opens the immersive Wrapped story', { timeout: 30_000 }, async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => demo,
      }),
    )
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Where did the attention go?' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Week' })).toBeInTheDocument()
    const wrappedTrigger = screen.getByRole('button', { name: /start your wrapped/i })
    await user.click(wrappedTrigger)
    expect(
      await screen.findByRole('dialog', { name: /developer lens wrapped/i }, LAZY_SURFACE),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: /you didn’t just write code/i }),
    ).toBeInTheDocument()

    await user.keyboard('{ArrowRight}')
    expect(
      await screen.findByRole('heading', { name: /repositories.*held the gravity/i }),
    ).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(wrappedTrigger).toHaveFocus())
  })

  it('requests a fresh dataset when the range changes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => demo,
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: 'Where did the attention go?' })

    await user.click(screen.getByRole('button', { name: '1 year' }))
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/dashboard?range=12m',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    // The Lab reads the same window, so the choice goes with the reader.
    await user.click(screen.getAllByRole('link', { name: 'Lab' })[0])
    expect(screen.getByRole('button', { name: '1 year' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shares the active Wrapped chapter without losing story position', { timeout: 30_000 }, async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => demo,
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: 'Where did the attention go?' })

    await user.click(screen.getByRole('button', { name: /start your wrapped/i }))
    await screen.findByRole('dialog', { name: /developer lens wrapped/i }, LAZY_SURFACE)
    await user.keyboard('{ArrowRight}')
    await user.click(await screen.findByRole('button', { name: /share chapter 2/i }))

    expect(
      await screen.findByRole('dialog', { name: /turn the lens into something/i }, LAZY_SURFACE),
    ).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /turn the lens into something/i }),
      ).not.toBeInTheDocument(),
    )
    expect(
      await screen.findByRole('dialog', { name: /developer lens wrapped.*repositories/i }),
    ).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /developer lens wrapped/i })).not.toBeInTheDocument(),
    )
  })

  it('offers a visitor of the public build their own Git log', async () => {
    vi.stubEnv('MODE', 'showcase')
    try {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => publicDemo }))
      render(<App />)
      expect(await screen.findByRole('link', { name: 'Try your own Git log' })).toHaveAttribute('href', 'your-log.html')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('keeps the hosted showcase explicitly synthetic and avoids inert PR links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => publicDemo,
      }),
    )
    render(<App />)

    expect(await screen.findByText('Public demo')).toBeInTheDocument()
    expect(screen.getByText(/every project and event below is invented/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Run it on your repositories' })).toHaveAttribute(
      'href',
      'https://github.com/Chris0Jeky/developer-lens#private-local-lens',
    )
    // A local build has no such page, so it must not link to it.
    expect(screen.queryByRole('link', { name: 'Try your own Git log' })).not.toBeInTheDocument()
    expect(screen.getByText(/no personal github data/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /AGPL-3.0-only source/i })).toHaveAttribute(
      'href',
      'https://github.com/Chris0Jeky/developer-lens',
    )
    expect(
      screen.queryByRole('link', { name: /shape the signal pipeline/i }),
    ).not.toBeInTheDocument()
  })

  function serve(data: typeof demo | typeof publicDemo) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => data }))
  }

  it('reaches the Lab exhibits from the room navigation rather than a typed URL', async () => {
    serve(publicDemo)
    const user = userEvent.setup()
    render(<App />)
    const rooms = await screen.findByRole('navigation', { name: 'Rooms' })
    await screen.findByRole('heading', { name: 'Where did the attention go?' })

    await user.click(within(rooms).getByRole('link', { name: 'Lab' }))
    expect(window.location.search).toBe('?view=lab')
    expect(within(rooms).getByRole('link', { name: 'Lab' })).toHaveAttribute('aria-current', 'page')
    const surfaces = screen.getByRole('navigation', { name: /evidence surfaces/i })
    expect(within(surfaces).getByRole('link', { name: /integration shape atlas/i })).toHaveAttribute(
      'href',
      '?view=integration-shape',
    )
    expect(
      within(surfaces).getByRole('link', { name: /method trial.*more complex detector was rejected/i }),
    ).toHaveAttribute('href', '?view=method-trial')
  })

  it.each([
    ['offers the cockpit beside a private dashboard', demo, true],
    ['hides the local-only cockpit on the hosted showcase', publicDemo, false],
  ])('%s', async (_name, data, offered) => {
    serve(data)
    window.history.replaceState({}, '', '/?view=sources')
    render(<App />)
    await screen.findByRole('heading', { name: /cannot see/i }, LAZY_SURFACE)
    expect(screen.queryAllByRole('link', { name: /coverage cockpit/i })).toHaveLength(offered ? 1 : 0)
  })

  it.each(['/#projects', '/?view=system#repo-ledger'])('keeps %s on Projects', async (address) => {
    serve(publicDemo)
    window.history.replaceState({}, '', address)
    render(<App />)
    const tabs = await screen.findByRole('navigation', { name: /sections/i }, LAZY_SURFACE)
    expect(within(tabs).getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page')
  })

  it('moves focus into the new room when the link that opened it is gone', async () => {
    serve(publicDemo)
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('link', { name: /visit the lab/i }))
    expect(screen.getByRole('main', { name: 'Lab' })).toHaveFocus()
  })

  it('opens a private dashboard on Story once and on System afterwards', async () => {
    serve({ ...demo, meta: { ...demo.meta, mode: 'private' as const } })
    const first = render(<App />)
    await screen.findByRole('heading', { name: 'Where did the attention go?' })
    first.unmount()

    render(<App />)
    expect(await screen.findByRole('navigation', { name: /sections/i }, LAZY_SURFACE)).toBeInTheDocument()
  })

  it('never lets the sample change where the next visit opens', async () => {
    serve(publicDemo)
    render(<App />)
    await screen.findByRole('heading', { name: 'Where did the attention go?' })
    expect(window.localStorage.length).toBe(0)
  })

  it('renders the Atlas route with a way back to the Lab', { timeout: 30_000 }, async () => {
    vi.stubGlobal('fetch', vi.fn())
    window.history.replaceState({}, '', '/?view=integration-shape')

    render(<App />)

    expect(await screen.findByTestId('integration-shape-atlas', {}, LAZY_SURFACE)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /the lab.*integration shape/i })).toHaveAttribute('href', '?view=lab')
  })

  it('renders the lazy offline Method Trial route without fetching or disturbing the dashboard fallback', { timeout: 30_000 }, async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    window.history.replaceState({}, '', '/?view=method-trial')

    render(<App />)

    expect(await screen.findByTestId('method-trial-panel', {}, LAZY_SURFACE)).toBeInTheDocument()
    expect(screen.getByText('Method trial · C0 invented evidence')).toBeInTheDocument()
    expect(screen.getByText('REJECTED')).toBeInTheDocument()
    expect(screen.getAllByTestId('method-trial-timeline')).toHaveLength(3)
    expect(screen.getByRole('link', { name: /the lab.*method trial/i })).toHaveAttribute('href', '?view=lab')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renders the offline V2 story, filters every evidence level, and never fetches', { timeout: 30_000 }, async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    window.history.replaceState({}, '', '/?demo=v2')
    const user = userEvent.setup()

    render(<App />)

    expect(await screen.findByText(/invented c0 story/i, {}, LAZY_SURFACE)).toBeInTheDocument()
    expect(screen.getAllByText(/no account, repository, or local-history input/i)).toHaveLength(2)
    expect(screen.getByRole('heading', { name: /short, repeatable waves/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /small batches keep/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /optimized for deliberate coordination/i })).toBeInTheDocument()
    const storySteps = screen.getAllByRole('listitem')
    expect(storySteps.slice(0, 3).map((step) => step.textContent)).toEqual([
      expect.stringContaining('Observed'),
      expect.stringContaining('Derived'),
      expect.stringContaining('Hypothesis'),
    ])
    expect(screen.getByRole('region', { name: /story path/i })).toHaveTextContent(
      /3 active windows in the synthetic timeline/i,
    )
    expect(screen.getByText(/synthetic timestamps describe/i)).toBeInTheDocument()
    expect(
      screen.getByRole('complementary', { name: /question to carry forward/i }),
    ).toHaveTextContent(/what additional evidence would distinguish/i)
    expect(Object.values(V2_DEMO_REGISTRATION.fieldClasses).every((fieldClass) => fieldClass === 'C0')).toBe(true)
    expect(() => V2_DEMO_REGISTRATION.schema.parse({ ...V2_DEMO_PAYLOAD, unexpected: true })).toThrow()
    expect(() => V2_DEMO_REGISTRATION.schema.parse({
      ...V2_DEMO_PAYLOAD,
      insightReflectionQuestions: ['A question on an observed card.', '', 'A bounded question.'],
    })).toThrow()
    expect(payloadForSink('public', V2_DEMO_REGISTRATION, V2_DEMO_PAYLOAD)).toEqual(V2_DEMO_PAYLOAD)
    for (const insight of V2_DEMO_INSIGHTS) {
      expect(screen.getByRole('heading', { name: insight.title })).toBeInTheDocument()
      expect(screen.getByText(insight.body)).toBeInTheDocument()
      for (const evidence of insight.evidence) expect(screen.getByText(evidence)).toBeInTheDocument()
      expect(insight.caveat).toBeTruthy()
      if (insight.caveat) expect(screen.getByText(insight.caveat, { exact: false })).toBeInTheDocument()
    }

    await user.click(screen.getByRole('button', { name: /observed/i }))
    expect(screen.getByRole('heading', { name: /short, repeatable waves/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /small batches keep/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /derived/i }))
    expect(screen.getByRole('heading', { name: /small batches keep/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /short, repeatable waves/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /hypothesis/i }))
    expect(screen.getByRole('heading', { name: /optimized for deliberate coordination/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /small batches keep/i })).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
