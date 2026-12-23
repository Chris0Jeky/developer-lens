import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { StoryRoom } from './StoryRoom'

it('closes on a question in plain words, with its evidence as large figures', () => {
  const data = analyzeDataset(createDemoDataset('6m'))
  render(<StoryRoom data={data} navigate={vi.fn()} onOpenShare={vi.fn()} onOpenWrapped={vi.fn()} publicShowcase />)

  const section = screen.getByRole('region', { name: 'Was this a season of looking after what already existed?' })
  // The rule fires from 45%, so the title must not say "most".
  expect(section).toHaveTextContent('Hypothesis: Much of the sorted work was upkeep')
  expect(section).not.toHaveTextContent(/trace|stewardship|signals|operational/iu)
  const figures = [...section.querySelectorAll('li strong')].map((node) => node.textContent)
  expect(figures).toEqual([expect.stringMatching(/^\d+%$/u), expect.stringMatching(/^\d+%$/u), `${data.summary.mergedPullRequests}`])
})
