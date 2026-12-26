import { useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Lock } from 'lucide-react'
import { fullNumber } from '../lib/format'
import { MAX_RIDGES, ridgeLine } from '../lib/systemWeeks'
import { MonthAxis, WeekPicker, WeekTable, type PictureProps } from './WeekParts'

export function WeekRidges({ consoleHref, model, navigate, onHover, onKeep, week }: PictureProps) {
  const [chosen, setChosen] = useState<string>()
  const [pointed, setPointed] = useState<string>()
  const open = useRef<HTMLAnchorElement>(null)
  const { repositories, weeks } = model
  const link = (
    <a className="rhythm__open" href={consoleHref} onClick={navigate} ref={open}>
      Open in the console <ArrowRight aria-hidden="true" size={15} />
    </a>
  )

  if (!repositories) {
    return (
      <div className="ridges__missing">
        <p>
          This dashboard file was made before week-by-week history was kept, so there are no ridges to draw. Run npm run
          analyze to add it; nothing is collected again. The console works without it.
        </p>
        {link}
      </div>
    )
  }

  // The largest stands in front, at the bottom, so it hides nothing.
  const drawn = repositories.filter(({ total }) => total > 0).slice(0, MAX_RIDGES).reverse()
  const left = repositories.length - drawn.length
  const peak = Math.max(1, ...drawn.flatMap(({ weights }) => weights))
  // Just enough sky above the first row for whichever ridge reaches highest.
  const head = `max(${drawn
    .map(({ weights }, row) => `var(--tall) * ${Math.max(...weights) / peak} - var(--gap) * ${row + 1}`)
    .concat('0px')
    .join(', ')})`
  const forward = drawn.find(({ key }) => key === pointed) ?? drawn.find(({ key }) => key === chosen)
  const active = repositories.filter(({ weights }) => weights[week] > 0).sort((a, b) => b.weights[week] - a.weights[week])
  const weekName = `Week of ${weeks[week].label}`
  const reading = forward
    ? `${forward.name} ${fullNumber(forward.weights[week])}`
    : active.slice(0, 3).map(({ name, weights }) => `${name} ${fullNumber(weights[week])}`).join(', ') || 'nothing seen in any repository'

  return (
    <>
      <div className="ridges" data-forward={forward ? '' : undefined} style={{ '--head': head } as CSSProperties}>
        {drawn.map((repository, index) => {
          const line = ridgeLine(repository.weights, peak)
          const weight = repository.weights[week]
          return (
            <div
              className="ridge"
              data-front={repository === forward || undefined}
              key={repository.key}
              style={{ '--tone': repository.tone, '--row': index } as CSSProperties}
            >
              <button
                aria-pressed={repository.key === chosen}
                onClick={() => setChosen((key) => (key === repository.key ? undefined : repository.key))}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(repository.key)}
                onPointerLeave={() => setPointed(undefined)}
                title={repository.name}
                type="button"
              >
                {repository.isPrivate && <><Lock aria-label="Private" size={10} /> </>}
                {repository.name}
              </button>
              <div className="ridge__plot">
                <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${weeks.length} 100`}>
                  <defs>
                    <linearGradient id={`ridge-${index}`} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor={repository.tone} stopOpacity="0.55" />
                      <stop offset="1" stopColor={repository.tone} stopOpacity="0.04" />
                    </linearGradient>
                  </defs>
                  <path className="ridge__ground" d={`${line}V100H0Z`} />
                  <path d={`${line}V100H0Z`} fill={`url(#ridge-${index})`} />
                  <path className="ridge__line" d={line} />
                </svg>
                {(weight > 0 || repository === forward) && (
                  <i
                    aria-hidden="true"
                    className="ridge__dot"
                    style={{ left: `${((week + 0.5) / weeks.length) * 100}%`, bottom: `${(weight / peak) * 100}%` }}
                  >
                    {repository === forward && <b>{fullNumber(weight)}</b>}
                  </i>
                )}
              </div>
            </div>
          )
        })}
        <WeekPicker
          describe={`${weekName}: ${reading}`}
          model={model}
          onHover={onHover}
          onKeep={onKeep}
          onOpen={() => open.current?.click()}
          week={week}
        />
        <MonthAxis model={model} />
      </div>
      <div className="ridges__reading">
        <strong className="rhythm__week">{weekName}</strong>
        <p data-testid="ridges-reading">
          {forward ? (
            <span style={{ '--tone': forward.tone } as CSSProperties}>
              <i aria-hidden="true" />
              {forward.name} <b>{fullNumber(forward.weights[week])}</b>
            </span>
          ) : active.length > 0 ? (
            active.slice(0, 3).map((repository) => (
              <span key={repository.key} style={{ '--tone': repository.tone } as CSSProperties}>
                <i aria-hidden="true" />
                {repository.name} <b>{fullNumber(repository.weights[week])}</b>
              </span>
            ))
          ) : (
            <span>Nothing seen in any repository</span>
          )}
          {!forward && active.length > 3 && <span>and {active.length - 3} more</span>}
        </p>
        {link}
      </div>
      <p className="rhythm__note">
        Choose a name to bring its ridge forward. The numbers are weights: a commit counts 1, an issue 2, a review 3 and
        an opened pull request 5. They say where activity was visible, not what it was worth.
        {left > 0 && ` ${left} quieter ${left === 1 ? 'repository is' : 'repositories are'} only in the table.`}
      </p>
      <WeekTable
        columns={repositories.map(({ name, weights }) => ({ label: name, value: (index) => weights[index] }))}
        model={model}
        summary="The same ridges as a table"
        week={week}
      />
    </>
  )
}
