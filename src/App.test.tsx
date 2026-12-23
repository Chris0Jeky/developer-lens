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

    expect(await screen.findByText('Your development trail,')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /go past totals/i })).toBeInTheDocument()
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
    await screen.findByText('Your development trail,')

    await user.click(screen.getByRole('button', { name: '1 year' }))
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/dashboard?range=12m',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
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
    await screen.findByText('Your development trail,')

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
    expect(screen.getByText(/no personal github data/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /AGPL-3.0-only source/i })).toHaveAttribute(
      'href',
      'https://github.com/Chris0Jeky/developer-lens',
    )
    expect(
      screen.queryByRole('link', { name: /shape the signal pipeline/i }),
    ).not.toBeInTheDocument()
  })

  it('reaches the Integration Shape Atlas from the dashboard rather than a typed URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => demo,
      }),
    )
    render(<App />)
    await screen.findByText('Your development trail,')

    const surfaces = screen.getByRole('navigation', { name: /evidence surfaces/i })
    expect(
      within(surfaces).getByRole('link', { name: /integration shape atlas/i }),
    ).toHaveAttribute('href', '?view=integration-shape')
    expect(
      within(surfaces).getByRole('link', { name: /method trial.*more complex detector was rejected/i }),
    ).toHaveAttribute('href', '?view=method-trial')
    expect(within(surfaces).getByRole('link', { name: /coverage cockpit/i })).toHaveAttribute(
      'href',
      '?view=cockpit-v2',
    )
  })

  it('offers the Atlas but not the local-only cockpit on the hosted showcase', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => publicDemo,
      }),
    )
    render(<App />)
    await screen.findByText('Public demo')

    const surfaces = screen.getByRole('navigation', { name: /evidence surfaces/i })
    expect(within(surfaces).getByRole('link', { name: /integration shape atlas/i })).toBeInTheDocument()
    expect(within(surfaces).getByRole('link', { name: /method trial.*more complex detector was rejected/i })).toBeInTheDocument()
    expect(within(surfaces).queryByRole('link', { name: /coverage cockpit/i })).not.toBeInTheDocument()
  })

  it('renders the Atlas route with a way back to the dashboard', { timeout: 30_000 }, async () => {
    vi.stubGlobal('fetch', vi.fn())
    window.history.replaceState({}, '', '/?view=integration-shape')

    render(<App />)

    expect(await screen.findByTestId('integration-shape-atlas', {}, LAZY_SURFACE)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /integration shape/i })).toHaveAttribute('href', '?')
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
    expect(screen.getByRole('link', { name: /developer lens.*method trial/i })).toHaveAttribute('href', '?')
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
