import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { LabRoom } from './LabRoom'

const LAZY = { timeout: 8_000 }
const data = analyzeDataset(createDemoDataset('6m'))

describe('the Lab', () => {
  afterEach(cleanup)

  it('keeps the answers closed until a record is answered, then judges the methods', { timeout: 30_000 }, async () => {
    const user = userEvent.setup()
    render(<LabRoom data={data} />)
    const puzzle = await screen.findByRole('region', { name: 'Spot the change' }, LAZY)
    expect(within(puzzle).queryByText(/false alarm/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /alerts in weeks/i })).not.toBeInTheDocument()

    fireEvent.change(within(puzzle).getByRole('slider'), { target: { value: '57' } })
    await user.click(within(puzzle).getByRole('button', { name: 'The work changed here' }))
    const answer = within(puzzle).getByRole('status')
    expect(answer).toHaveTextContent('Only the instrument changed, in week 60.')
    expect(answer).toHaveTextContent('You said the work changed in week 57, 3 weeks away.')
    expect(answer).toHaveTextContent('The rolling median raised 6 false alarms.')
    expect(answer).toHaveTextContent('The Bayesian method raised 8 false alarms.')
  })

  it('opens the dial after the third answer and reports what each setting costs', { timeout: 30_000 }, async () => {
    const user = userEvent.setup()
    render(<LabRoom data={data} />)
    const puzzle = await screen.findByRole('region', { name: 'Spot the change' }, LAZY)
    const dial = screen.getByRole('region', { name: 'Turn the dial' })
    for (const name of [/record a/i, /record b/i, /record c/i]) {
      expect(within(dial).queryByRole('slider')).not.toBeInTheDocument()
      await user.click(within(puzzle).getByRole('button', { name }))
      await user.click(within(puzzle).getByRole('button', { name: 'Nothing changed' }))
    }
    expect(within(dial).getByText(/^Catches the real change, with 18 false alarms/)).toBeInTheDocument()
    fireEvent.change(within(dial).getByRole('slider'), { target: { value: '5' } })
    expect(within(dial).getByText(/^Misses the real change, with 1 false alarm across/)).toBeInTheDocument()
  })

  it('keeps open changes in the count, and draws no curve from too few', () => {
    const { unmount } = render(<LabRoom data={data} />)
    const curve = screen.getByRole('region', { name: /stay open/i })
    expect(curve).toHaveTextContent('Based on 24 pull requests: 21 finished and 3 still open')
    expect(within(curve).getByRole('slider')).toHaveAccessibleName('Days since a change was opened')
    unmount()

    render(<LabRoom data={{ ...data, pullRequests: data.pullRequests.slice(0, 9) }} />)
    expect(screen.getByText(/fewer than 10 pull requests/i)).toBeInTheDocument()
  })
})
