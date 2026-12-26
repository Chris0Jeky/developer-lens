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
    expect(within(puzzle).queryByRole('img', { hidden: true })).not.toBeInTheDocument()
    expect(puzzle.querySelector('.record__truth')).toBeNull()

    fireEvent.change(within(puzzle).getByRole('slider'), { target: { value: '57' } })
    await user.click(within(puzzle).getByRole('button', { name: 'The work changed here' }))
    const heading = within(puzzle).getByRole('heading', { name: /^Only the instrument changed/ })
    expect(heading).toHaveFocus()
    const answer = heading.parentElement!
    expect(answer).toHaveTextContent('Only the instrument changed, in week 60.')
    expect(answer).toHaveTextContent('You said the work changed in week 57, 3 weeks away.')
    expect(answer).toHaveTextContent('The rolling median raised 6 false alarms.')
    expect(answer).toHaveTextContent('The Bayesian method raised 8 false alarms.')
    expect(within(puzzle).getByRole('button', { name: 'Record A answered' })).toBeInTheDocument()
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

  it('moves focus to the dial when it is opened early', async () => {
    const user = userEvent.setup()
    render(<LabRoom data={data} />)
    await user.click(await screen.findByRole('button', { name: 'Open it anyway' }, LAZY))
    expect(within(screen.getByRole('region', { name: 'Turn the dial' })).getByRole('slider')).toHaveFocus()
  })

  it('turns the dial on the weeks of the window and names every week it speaks up in', () => {
    const steady = data.weekly.map((week, index) => ({ ...week, total: index === 15 ? 60 : 20 + (index % 3) }))
    const own = { ...data, meta: { ...data.meta, mode: 'private' as const }, weekly: steady }
    render(<LabRoom data={own} />)
    const exhibit = screen.getByRole('region', { name: 'Now point it at your own weeks' })
    expect(exhibit).toHaveTextContent(`Speaks up once in the ${steady.length - 10} weeks it can judge.`)
    expect(exhibit).toHaveTextContent(`Week of ${steady[15].label}: 60 events, where about 21 had been usual.`)
    expect(within(exhibit).getByRole('img')).toHaveAccessibleName(`Alerts in weeks of ${steady[15].label}`)
    fireEvent.change(within(exhibit).getByRole('slider'), { target: { value: '1' } })
    expect(exhibit).not.toHaveTextContent('Silent')
  })

  it('gives the years of a record that starts in one and ends in the next', () => {
    const weekly = data.weekly.slice(0, 20).map((week, index) => ({
      ...week,
      week: new Date(Date.UTC(2025, 11, 22 + index * 7)).toISOString().slice(0, 10),
      total: index === 15 ? 60 : 20 + (index % 3),
    }))
    render(<LabRoom data={{ ...data, weekly }} />)
    expect(screen.getByText('Events a week, 29 Dec 2025 to 27 Apr 2026')).toBeInTheDocument()
  })

  it('leaves the cut first and last week out, says when a source was incomplete, and needs nine full weeks', () => {
    // Read as a full week, the last one would raise the loudest alarm of all.
    const weekly = data.weekly.slice(0, 11).map((week, index) => ({ ...week, total: index % 10 === 0 ? 0 : 20 }))
    const meta = { ...data.meta, coverage: [{ ...data.meta.coverage[0], status: 'partial' as const }] }
    const { unmount } = render(<LabRoom data={{ ...data, meta: { ...meta, mode: 'private' }, weekly }} />)
    const exhibit = screen.getByRole('region', { name: 'Now point it at your own weeks' })
    expect(exhibit).toHaveTextContent('Silent in the 1 week it can judge.')
    expect(exhibit).toHaveTextContent('a quiet week may only mean that less was collected')
    unmount()

    render(<LabRoom data={{ ...data, weekly: weekly.slice(0, 10) }} />)
    expect(screen.getByText(/needs at least 9 full weeks/i)).toBeInTheDocument()
  })

  it('reads a window of quick merges in hours, never as 0 days', () => {
    const opened = Date.parse(data.meta.from)
    const quick = Array.from({ length: 12 }, (_, index) => ({
      ...data.pullRequests[0],
      state: 'MERGED',
      createdAt: new Date(opened).toISOString(),
      mergedAt: new Date(opened + (index + 1) * 3_600_000).toISOString(),
    }))
    const { rerender } = render(<LabRoom data={{ ...data, pullRequests: quick }} />)
    const curve = screen.getByRole('region', { name: /stay open/i })
    expect(curve).toHaveTextContent('After 6 hours, about 50% of changes are still open.')
    expect(curve).toHaveTextContent('half are done by 6 hours')
    const slider = within(curve).getByRole('slider')
    expect(slider).toHaveAttribute('max', '10')
    fireEvent.change(slider, { target: { value: '10' } })
    expect(curve.querySelector('i')!.style.left).toBe('100%')

    // The other window counts in days: ten hours must not turn into ten days.
    rerender(<LabRoom data={data} />)
    expect(within(curve).getByRole('slider')).toHaveAccessibleName('Time since a change was opened, in days')
    expect(within(curve).getByRole('slider')).toHaveValue('0')
  })

  it('keeps open changes in the count, and draws no curve from too few', () => {
    const { unmount } = render(<LabRoom data={data} />)
    const curve = screen.getByRole('region', { name: /stay open/i })
    expect(curve).toHaveTextContent('Based on 24 pull requests opened in this window: 21 finished and 3 still open')
    expect(within(curve).getByRole('slider')).toHaveAccessibleName('Time since a change was opened, in days')
    unmount()

    render(<LabRoom data={{ ...data, pullRequests: data.pullRequests.slice(0, 9) }} />)
    expect(screen.getByText(/fewer than 10 pull requests/i)).toBeInTheDocument()
  })
})
