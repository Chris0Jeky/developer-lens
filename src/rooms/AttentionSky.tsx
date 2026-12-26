import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Lock, Pause, Play } from 'lucide-react'
import {
  lightPosition,
  lightSize,
  radiusForShare,
  RINGS,
  SKY_EXTENT,
  skyMoments,
  TRAIL_STEPS,
  valueAt,
  weekFigure,
  type Sky,
  type SkyLight,
} from '../lib/attentionSky'
import { percentage, weekEnds } from '../lib/format'
import { chooseSides, estimateFrame, labelsWithRoom, type SkyFrame } from '../lib/skyNames'

const MS_PER_WEEK = 430
const SEEK_MS = 650

type Motion =
  | { kind: 'play' }
  | { kind: 'seek'; from: number; to: number }

/**
 * One moving number, in weeks. Everything on screen is computed from it, so nothing can drift apart.
 * The map opens by playing once; for a reader who asked for less motion it opens on the last week.
 * While something covers it, it waits where it is.
 */
function usePlayhead(last: number, reduceMotion: boolean, covered: boolean) {
  const start = reduceMotion ? last : 0
  const [playhead, setPlayhead] = useState(start)
  const [motion, setMotion] = useState<Motion | null>(reduceMotion ? null : { kind: 'play' })
  const current = useRef(start)

  useEffect(() => {
    if (!motion || covered) return
    const from = current.current
    let frame = 0
    let startedAt: number | undefined
    const step = (now: number) => {
      startedAt ??= now
      const elapsed = now - startedAt
      let next: number
      let done: boolean
      if (motion.kind === 'play') {
        const travelled = elapsed / (reduceMotion ? MS_PER_WEEK * 2.5 : MS_PER_WEEK)
        next = Math.min(last, from + (reduceMotion ? Math.floor(travelled) : travelled))
        done = next >= last
      } else {
        const progress = Math.min(1, elapsed / SEEK_MS)
        next = motion.from + (motion.to - motion.from) * (1 - (1 - progress) ** 3)
        done = progress >= 1
      }
      current.current = next
      setPlayhead(next)
      if (done) setMotion(null)
      else frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(frame)
  }, [covered, last, motion, reduceMotion])

  const jump = useCallback((week: number) => {
    setMotion(null)
    current.current = week
    setPlayhead(week)
  }, [])
  const seek = useCallback(
    (week: number) => {
      if (reduceMotion) jump(week)
      else setMotion({ kind: 'seek', from: current.current, to: week })
    },
    [jump, reduceMotion],
  )
  const toggle = useCallback(() => {
    if (current.current >= last) current.current = 0
    setMotion((active) => (active?.kind === 'play' ? null : { kind: 'play' }))
  }, [last])

  return { playhead, playing: motion?.kind === 'play', jump, seek, toggle }
}

function toPercent(value: number): number {
  return 50 + (value / SKY_EXTENT) * 50
}

const pointList = (points: ReadonlyArray<{ x: number; y: number }>) => points.map(({ x, y }) => `${x},${y}`).join(' ')

/** Measures the drawing and every label in it, again whenever a size or a font changes one of them. */
function useSkyFrame(sky: Sky) {
  const stage = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState(() => estimateFrame(sky))
  useLayoutEffect(() => {
    const element = stage.current
    if (!element) return
    const names = [...element.querySelectorAll<HTMLElement>('[data-name]')]
    const rings = [...element.querySelectorAll<HTMLElement>('[data-ring]')]
    const measure = () => {
      if (element.clientWidth === 0) return
      const next: SkyFrame = {
        width: element.clientWidth,
        height: element.clientHeight,
        line: Math.max(...names.map((name) => name.offsetHeight)),
        names: Object.fromEntries(names.map((name) => [name.dataset.name, name.offsetWidth])),
        rings: Object.fromEntries(rings.map((ring) => [ring.dataset.ring, ring.offsetWidth])),
      }
      setFrame((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    const observer = new ResizeObserver(measure)
    for (const target of [element, ...names, ...rings]) observer.observe(target)
    return () => observer.disconnect()
  }, [sky])
  return { stage, frame }
}

function Trail({ light, playhead }: { light: SkyLight; playhead: number }) {
  let previous = lightPosition(light, playhead)
  return (
    <>
      {TRAIL_STEPS.map((back, index) => {
        const at = playhead - back
        if (at < light.firstWeek) return null
        const next = lightPosition(light, at)
        const segment = (
          <line
            key={back}
            opacity={0.55 * (1 - index / TRAIL_STEPS.length)}
            stroke={light.color}
            x1={previous.x}
            x2={next.x}
            y1={previous.y}
            y2={next.y}
          />
        )
        previous = next
        return segment
      })}
    </>
  )
}

/** `children` finishes the reading guide: what counts as activity here, and what is not drawn. */
export function AttentionSky({ children, covered = false, sky }: { children: ReactNode; covered?: boolean; sky: Sky }) {
  const last = sky.weeks.length - 1
  const reduceMotion = useReducedMotion() ?? false
  const { playhead, playing, jump, seek, toggle } = usePlayhead(last, reduceMotion, covered)
  const [selectedKey, setSelectedKey] = useState<string>()
  const moments = useMemo(() => skyMoments(sky), [sky])
  const { stage, frame } = useSkyFrame(sky)
  const sides = useMemo(() => chooseSides(sky, frame), [sky, frame])

  const week = Math.round(playhead)
  const before = Math.floor(playhead)
  const mix = playhead - before
  const visible = sky.lights.filter((light) => playhead > light.firstWeek - 1)
  const standing = sky.lights
    .filter((light) => week >= light.firstWeek)
    .sort((a, b) => b.shares[week] - a.shares[week])
  const selected = standing.find((light) => light.key === selectedKey)
  const [firstSeen, lastSeen] = selected ? weekEnds(sky.weeks[selected.firstWeek].week, sky.weeks[selected.lastWeek].week) : []
  const moment = moments.findLast((candidate) => candidate.week <= playhead + 0.01)
  const room = labelsWithRoom(sky, frame, sides, playhead, selected?.key)
  const maximumTotal = Math.max(1, ...sky.weeks.map(({ total }) => total))
  const leaders = standing.filter((light) => light.shares[week] > 0).slice(0, 3)

  return (
    <div className="sky">
      <div className="sky__stage" data-testid="sky-stage" ref={stage}>
        <svg
          aria-hidden="true"
          className="sky__chart"
          preserveAspectRatio="none"
          viewBox={`${-SKY_EXTENT} ${-SKY_EXTENT} ${SKY_EXTENT * 2} ${SKY_EXTENT * 2}`}
        >
          <defs>
            <radialGradient id="sky-core">
              <stop offset="0" stopColor="#f0be73" stopOpacity="0.2" />
              <stop offset="0.35" stopColor="#4d86ad" stopOpacity="0.13" />
              <stop offset="1" stopColor="#4d86ad" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="0" cy="0" fill="url(#sky-core)" r={SKY_EXTENT} />
          {RINGS.map(({ share }) => (
            <circle className="sky__ring" cx="0" cy="0" key={share} r={radiusForShare(share)} />
          ))}
          <polyline className="sky__figure" opacity={1 - mix} points={pointList(weekFigure(sky.lights, before, playhead))} />
          <polyline className="sky__figure" opacity={mix} points={pointList(weekFigure(sky.lights, before + 1, playhead))} />
          <g className="sky__trails">
            {visible.map((light) => (
              <Trail key={light.key} light={light} playhead={playhead} />
            ))}
          </g>
        </svg>
        {RINGS.map(({ share, label }) => (
          <span
            aria-hidden="true"
            className="sky__ring-label"
            data-ring={label}
            key={label}
            style={{
              top: `${toPercent(radiusForShare(share))}%`,
              visibility: room.rings.has(label) ? undefined : 'hidden',
            }}
          >
            {label}
          </span>
        ))}
        {sky.lights.map((light, index) => {
          const { x, y } = lightPosition(light, playhead)
          const share = valueAt(light.shares, playhead)
          const size = lightSize(light, playhead, sky.peakCumulative)
          const crowded = !room.names.has(light.key)
          // Asked for by hover or focus, a crowded name slides along its light instead of off the edge.
          const side = crowded ? (y > 0 ? 'above' : 'below') : sides[index]
          return (
            <button
              aria-label={`${light.name}, ${share > 0 ? `${percentage(light.shares[week])} of the last four weeks` : 'quiet for the last four weeks'}`}
              aria-pressed={selected === light}
              className={`sky__light sky__light--${side}${share < 0.005 ? ' sky__light--quiet' : ''}${crowded ? ' sky__light--crowded' : ''}`}
              key={light.key}
              onClick={() => setSelectedKey((key) => (key === light.key ? undefined : light.key))}
              style={
                {
                  left: `${toPercent(x)}%`,
                  top: `${toPercent(y)}%`,
                  opacity: Math.max(0, Math.min(1, playhead - (light.firstWeek - 1))),
                  visibility: visible.includes(light) ? undefined : 'hidden',
                  '--light': light.color,
                  '--size': `${size}px`,
                  '--anchor': `${-((x / SKY_EXTENT + 1) / 2) * 100}%`,
                } as CSSProperties
              }
              type="button"
            >
              <i />
              {/* A ripple on the light the story has just named. */}
              {moment?.repositoryKey === light.key && playhead - moment.week < 3 && (
                <b aria-hidden="true" key={moment.week} />
              )}
              <span data-name={light.key}>
                {light.isPrivate && <Lock aria-hidden="true" size={9} />}
                {light.name}
              </span>
            </button>
          )
        })}
      </div>

      <div className="sky__console">
        <button className="sky__play" onClick={toggle} type="button">
          {playing ? <Pause aria-hidden="true" size={17} /> : <Play aria-hidden="true" fill="currentColor" size={17} />}
          {playing ? 'Pause' : playhead >= last ? 'Replay' : 'Play'}
        </button>
        <div className="sky__timeline">
          <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${sky.weeks.length} 1`}>
            {sky.weeks.map(({ week: key, total }, index) => {
              const height = total > 0 ? Math.max(0.06, total / maximumTotal) : 0
              return (
                <rect
                  className={index <= week ? 'is-past' : undefined}
                  height={height}
                  key={key}
                  width={0.72}
                  x={index + 0.14}
                  y={1 - height}
                />
              )
            })}
          </svg>
          {moments.map((entry) => (
            <i
              aria-hidden="true"
              className={`sky__mark${entry.week <= playhead + 0.01 ? ' is-past' : ''}`}
              key={entry.week}
              style={{ left: `${((entry.week + 0.5) / sky.weeks.length) * 100}%` }}
            />
          ))}
          <i aria-hidden="true" className="sky__needle" style={{ left: `${((playhead + 0.5) / sky.weeks.length) * 100}%` }} />
          <input
            aria-label="Week"
            aria-valuetext={`Week of ${sky.weeks[week].label}. ${leaders.map((light) => `${light.name} ${percentage(light.shares[week])}`).join(', ') || 'Nothing visible'}`}
            max={last}
            min={0}
            onChange={(event) => jump(Number(event.target.value))}
            step={1}
            type="range"
            value={week}
          />
        </div>
        <div className="sky__week">
          <small>Week of</small>
          {sky.weeks[week].label}
        </div>
      </div>

      <div className="sky__reading">
        <div aria-live={playing ? 'off' : 'polite'} className="sky__caption">
          {selected ? (
            <>
              <h2>{selected.name}</h2>
              <p>
                {selected.shares[week] > 0
                  ? `${percentage(selected.shares[week])} of the visible activity in the last four weeks.`
                  : 'Nothing visible in the last four weeks.'}{' '}
                First seen in the week of {firstSeen}, last seen in the week of {lastSeen}.
              </p>
              <button className="quiet-button" onClick={() => setSelectedKey(undefined)} type="button">
                Back to the story
              </button>
            </>
          ) : moment ? (
            <>
              <small>Week of {sky.weeks[moment.week].label}</small>
              <h2>{moment.title}</h2>
              <p>{moment.detail}</p>
            </>
          ) : (
            <>
              <h2>The window opens</h2>
              <p>Each light appears when it is first seen.</p>
            </>
          )}
        </div>
        {moments.length > 0 && (
          <ol aria-label="Weeks worth stopping at" className="sky__moments">
            {moments.map((entry) => (
              <li key={entry.week}>
                <button
                  aria-current={entry === moment ? 'step' : undefined}
                  onClick={() => {
                    setSelectedKey(undefined)
                    seek(entry.week)
                  }}
                  type="button"
                >
                  <small>{sky.weeks[entry.week].label}</small>
                  {entry.title}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <details className="sky__list">
        <summary>How to read it, and the same week as a list</summary>
        <p>
          Closer to the centre means a larger part of the last four weeks. A bigger light has more activity
          so far in the window. Direction only keeps the lights apart. Lines join the lights active in the same
          week. This maps where activity was visible, not what it was worth. {children}
        </p>
        <ul>
          {standing.map((light) => (
            <li key={light.key}>
              <span>{light.name}</span>
              <strong>{light.shares[week] > 0 ? percentage(light.shares[week]) : 'quiet'}</strong>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
