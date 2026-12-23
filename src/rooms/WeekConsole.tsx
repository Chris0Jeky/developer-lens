import type { CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { formatDay, fullNumber } from '../lib/format'
import { counted, EVENT_KINDS } from '../lib/systemWeeks'
import { MonthAxis, WeekPicker, WeekTable, type PictureProps } from './WeekParts'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** With few enough events each one is drawn as its own block, so a reader can count them. */
const COUNTABLE = 24

export function WeekConsole({ model, onHover, onKeep, week }: PictureProps) {
  const { mostEvents, repositories, weeks } = model
  const now = weeks[week]
  const inside = now.days.filter((day) => day !== undefined).length
  const active = (repositories ?? [])
    .filter(({ weights }) => weights[week] > 0)
    .sort((a, b) => b.weights[week] - a.weights[week])
  const most = active[0]?.weights[week] ?? 1
  const smallLookAlike = mostEvents > 50
  const events = EVENT_KINDS.map(({ key, one, many }) => counted(now[key], one, many)).join(', ')

  return (
    <>
      <div className="console" style={{ '--most': mostEvents, '--weeks': weeks.length } as CSSProperties}>
        <div className="console__reading">
          <strong className="rhythm__week">Week of {now.label}</strong>
          <p data-testid="console-reading">
            {EVENT_KINDS.map(({ key, many, one, tone }) => (
              <span data-none={now[key] === 0 || undefined} key={key} style={{ '--tone': tone } as CSSProperties}>
                <i aria-hidden="true" />
                {counted(now[key], one, many)}
              </span>
            ))}
          </p>
          <div className="console__steps">
            <button aria-label="Previous week" disabled={week === 0} onClick={() => onKeep(week - 1)} type="button">
              <ChevronLeft aria-hidden="true" size={18} />
            </button>
            <button aria-label="Next week" disabled={week === weeks.length - 1} onClick={() => onKeep(week + 1)} type="button">
              <ChevronRight aria-hidden="true" size={18} />
            </button>
          </div>
        </div>
        <div className="console__plot" data-countable={mostEvents <= COUNTABLE || undefined}>
          {EVENT_KINDS.map(({ key, label, tone }) => {
            const peak = Math.max(...weeks.map((entry) => entry[key]))
            return (
              <div className="lane" key={key} style={{ '--tone': tone, '--peak': peak } as CSSProperties}>
                <span>
                  {label} <small>{peak > 0 ? `at most ${fullNumber(peak)} in a week` : 'none in this window'}</small>
                </span>
                <div aria-hidden="true" className="lane__weeks">
                  {weeks.map((entry, index) => (
                    <i
                      data-none={entry[key] === 0 || undefined}
                      data-now={index === week || undefined}
                      key={entry.week}
                      style={{ '--count': entry[key] } as CSSProperties}
                    />
                  ))}
                </div>
              </div>
            )
          })}
          <div className="lane lane--days">
            <span>
              Days <small>Monday at the top</small>
            </span>
            <div aria-hidden="true" className="lane__weeks">
              {weeks.map((entry, index) => (
                <div data-now={index === week || undefined} key={entry.week}>
                  {entry.days.map((day, weekday) => <i data-level={day?.level} key={weekday} />)}
                </div>
              ))}
            </div>
          </div>
          <WeekPicker
            describe={`Week of ${now.label}: ${events}, ${counted(now.activeDays, 'active day')}`}
            model={model}
            onHover={onHover}
            onKeep={onKeep}
            week={week}
          />
          <MonthAxis model={model} />
        </div>
        <div className="console__week">
          <section aria-label={`Days of the week of ${now.label}`}>
            <h3>
              {counted(now.activeDays, 'active day')}
              <small>
                {counted(now.total, 'signal')} in all
                {now.withoutDetail > 0 && `, ${fullNumber(now.withoutDetail)} without detail`}
                {inside < 7 && `. Only ${inside} of these 7 days ${inside === 1 ? 'is' : 'are'} inside the window`}
              </small>
            </h3>
            <ol>
              {now.days.map((day, weekday) => (
                <li data-none={!day?.signals || undefined} key={WEEKDAYS[weekday]} title={day && formatDay(day.date)}>
                  <i aria-hidden="true" data-level={day?.level} />
                  <span>{WEEKDAYS[weekday]}</span>
                  <b>{day ? fullNumber(day.signals) : ''}</b>
                  <small>{day ? day.mix.join(', ') || 'nothing seen' : 'outside the window'}</small>
                </li>
              ))}
            </ol>
          </section>
          <section aria-label={`Repositories in the week of ${now.label}`}>
            <h3>
              {counted(now.repositories, 'repository', 'repositories')}
              <small>by weight, as on the ridges</small>
            </h3>
            {repositories ? (
              <ul>
                {active.map((repository) => (
                  <li key={repository.key} style={{ '--tone': repository.tone, '--part': repository.weights[week] / most } as CSSProperties}>
                    <span title={repository.name}>
                      {repository.isPrivate && <Lock aria-label="Private" size={10} />}
                      {repository.name}
                    </span>
                    <i aria-hidden="true" />
                    <b>{fullNumber(repository.weights[week])}</b>
                  </li>
                ))}
                {active.length === 0 && <li>Nothing seen in any repository</li>}
              </ul>
            ) : (
              <p>This dashboard file was made before week-by-week history was kept. Run npm run analyze to add it.</p>
            )}
          </section>
        </div>
      </div>
      <p className="rhythm__note">
        A day square is brighter the more was seen, on a logarithmic scale, so one very large day does not hide the quiet
        ones. An empty place is a day outside the window.
        {smallLookAlike && ' A bar is never thinner than a visible line, so very small counts can look alike; the table has them exactly.'}{' '}
        Weights: a commit counts 1, an issue 2, a review 3 and an opened
        pull request 5.
      </p>
      <WeekTable
        columns={[
          ...EVENT_KINDS.map(({ key, label }) => ({ label, value: (index: number) => weeks[index][key] })),
          { label: 'All signals', value: (index) => weeks[index].total },
          { label: 'Active days', value: (index) => weeks[index].activeDays },
          { label: 'Repositories', value: (index) => weeks[index].repositories },
        ]}
        model={model}
        summary="The same weeks as a table"
        week={week}
      />
    </>
  )
}
