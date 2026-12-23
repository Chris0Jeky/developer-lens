import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { StoryRoom } from './StoryRoom'

afterEach(cleanup)

it('closes on a question in plain words, with its evidence as large figures', () => {
  const data = analyzeDataset(createDemoDataset('6m'))
  render(<StoryRoom data={data} navigate={vi.fn()} onOpenShare={vi.fn()} onOpenWrapped={vi.fn()} publicShowcase />)

  const section = screen.getByRole('region', { name: 'Was this a season of looking after what already existed?' })
  // The rule fires from 45%, so the title must not say "most".
  expect(section).toHaveTextContent('Hypothesis: Much of the work was upkeep')
  expect(section).not.toHaveTextContent(/trace|stewardship|signals|operational/iu)
  const figures = [...section.querySelectorAll('li strong')].map((node) => node.textContent)
  // The share is of every commit, the ones with no recognised subject included.
  expect(section).toHaveTextContent('of the commits read as upkeep')
  expect(figures).toEqual([expect.stringMatching(/^\d+%$/u), expect.stringMatching(/^\d+%$/u), `${data.summary.mergedPullRequests}`])
})

it('opens in motion, waits while something covers it, and goes on from there', async () => {
  const data = analyzeDataset(createDemoDataset('6m'))
  const room = (covered: boolean) => (
    <StoryRoom covered={covered} data={data} navigate={vi.fn()} onOpenShare={vi.fn()} onOpenWrapped={vi.fn()} publicShowcase />
  )
  const pass = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)))
  // The lights move with the playhead itself, not only once a week.
  const at = () => [...document.querySelectorAll<HTMLElement>('.sky__needle')].map((needle) => parseFloat(needle.style.left))[0]

  const { rerender } = render(room(false))
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  const opened = at()
  await pass(300)
  rerender(room(true))
  const covered = at()
  expect(covered).toBeGreaterThan(opened)
  await pass(300)
  expect(at()).toBe(covered)
  rerender(room(false))
  await pass(150)
  expect(at()).toBeGreaterThan(covered)
  expect(at()).toBeLessThan(covered + 20)
})
