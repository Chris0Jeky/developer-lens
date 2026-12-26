import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { DnaPanel } from './DnaPanel'

afterEach(cleanup)

it('names every slice of the ring, not only the first five', () => {
  const { archetype, dna, themes } = analyzeDataset(createDemoDataset('6m'))
  // The ring draws all of them, so a list of five would leave a slice without a name.
  expect(themes.length).toBeGreaterThan(5)
  render(<DnaPanel archetype={archetype} dna={dna} themes={themes} />)
  for (const { label } of themes) expect(screen.getByText(label)).toBeInTheDocument()
})
