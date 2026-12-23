import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { Insight, InsightOrder } from '../../shared/types'
import { InsightStack } from './InsightStack'

function insight(order: InsightOrder): Insight {
  return {
    id: `insight-${order}`,
    order,
    category: 'focus',
    eyebrow: `Level ${order}`,
    title: `Insight ${order}`,
    body: 'A bounded interpretation.',
    ...(order === 3
      ? { reflectionQuestion: 'What evidence would change this interpretation?' }
      : {}),
    evidence: ['One supporting signal'],
    caveat: 'One visible limitation.',
    confidence: 'high',
    score: 1,
  }
}

describe('InsightStack', () => {
  afterEach(cleanup)

  it('explains evidence levels and reports filtered results', async () => {
    const user = userEvent.setup()
    render(<InsightStack insights={[insight(1), insight(2), insight(3)]} />)

    expect(screen.getByText(/directly counted from the available sources/i)).toBeInTheDocument()
    expect(screen.getByText(/reproducible combination/i)).toBeInTheDocument()
    expect(screen.getByText(/interpretation supported by multiple signals/i)).toBeInTheDocument()
    expect(
      screen.getByRole('complementary', { name: /question to carry forward/i }),
    ).toHaveTextContent('What evidence would change this interpretation?')

    await user.click(screen.getByRole('button', { name: /hypothesis 1/i }))
    expect(screen.getByRole('button', { name: /hypothesis 1/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3')
    expect(screen.getByRole('heading', { name: 'Insight 3' })).toBeInTheDocument()
    expect(screen.getByText('What evidence would change this interpretation?')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Insight 1' })).not.toBeInTheDocument()
    expect(screen.queryByText(/this set of evidence has no/i)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Show all connections' }),
    ).not.toBeInTheDocument()
  })

  it.each([
    [1, /observed 0/i, 'No observed connection to show: none of the cards was counted directly from a source.'],
    [2, /derived 0/i, 'No derived connection to show: none of the cards combines observed fields.'],
    [3, /hypothesis 0/i, 'No hypothesis to show: a card becomes one only when several signals support it, and here none did.'],
  ] as const)('explains in place that level %s has no evidence', async (order, filter, explanation) => {
    const user = userEvent.setup()
    render(<InsightStack insights={([1, 2, 3] as const).filter((o) => o !== order).map(insight)} />)

    await user.click(screen.getByRole('button', { name: filter }))

    expect(screen.getByRole('button', { name: filter })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 2')
    expect(screen.getByText(explanation)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
  })

  it('reaches the reset by Tab and restores every card in order with focus kept', async () => {
    const user = userEvent.setup()
    const second = { ...insight(1), id: 'insight-1b', title: 'Insight 1b' }
    render(<InsightStack insights={[insight(2), insight(1), second]} />)
    const titles = () =>
      screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

    await user.click(screen.getByRole('button', { name: /hypothesis 0/i }))
    await user.tab()
    const reset = screen.getByRole('button', { name: 'Show all connections' })
    expect(reset).toHaveFocus()

    await user.keyboard('{Enter}')

    const all = screen.getByRole('button', { name: /all connections 3/i })
    expect(all).toHaveFocus()
    expect(all).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Showing 3 of 3')
    expect(titles()).toEqual(['Insight 2', 'Insight 1', 'Insight 1b'])
    expect(reset).not.toBeInTheDocument()
  })
})
