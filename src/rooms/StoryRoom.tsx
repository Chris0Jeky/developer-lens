import { useMemo } from 'react'
import { ArrowRight, FlaskConical, Play, Share2 } from 'lucide-react'
import type { DashboardData, Insight } from '../../shared/types'
import { buildSky } from '../lib/attentionSky'
import { formatRange } from '../lib/format'
import { AttentionSky } from './AttentionSky'
import { roomHref, type Navigate } from './useRoom'

const LEVELS = { 1: 'Observed', 2: 'Derived', 3: 'Hypothesis' } as const

/** "21 pull requests merged" reads better as a large 21 with its words beside it. */
function Evidence({ text }: { text: string }) {
  const [, figure, words] = /^(\d[\d.,]*%?)\s+(.+)$/u.exec(text) ?? []
  if (!figure) return <li>{text}</li>
  return (
    <li>
      <strong>{figure}</strong> {words}
    </li>
  )
}

/** The reading that goes furthest beyond counting. */
function closingReading(insights: readonly Insight[]): Insight | undefined {
  return insights.reduce<Insight | undefined>(
    (best, insight) => (!best || insight.order > best.order ? insight : best),
    undefined,
  )
}

interface StoryRoomProps {
  /** Wrapped or Share lies over the room. */
  covered?: boolean
  data: DashboardData
  navigate: Navigate
  publicShowcase: boolean
  onOpenShare: () => void
  onOpenWrapped: () => void
}

export function StoryRoom({ covered, data, navigate, onOpenShare, onOpenWrapped, publicShowcase }: StoryRoomProps) {
  const sky = useMemo(() => buildSky(data.repositories, data.weekly), [data])
  const reading = closingReading(data.insights)

  return (
    <div className="story-room">
      <header className="story-opening">
        <p className="story-opening__range">{formatRange(data.meta.from, data.meta.to)}</p>
        <h1>Where did the attention go?</h1>
        <p className="story-opening__lede">
          Every light is a repository. The closer to the centre, the more of that month&rsquo;s work it held.
        </p>
      </header>

      {sky ? (
        <AttentionSky covered={covered} key={`${data.meta.range}-${data.meta.from}`} sky={sky}>
          A commit counts 1, a pull request 5, a review 3 and an issue 2.
          {sky.hiddenCount > 0 &&
            ` ${sky.hiddenCount} more ${sky.hiddenCount === 1 ? 'repository is' : 'repositories are'} counted but not drawn.`}{' '}
          <a href={roomHref('system', 'projects')} onClick={navigate}>
            Every repository is in System, under Projects.
          </a>
        </AttentionSky>
      ) : (
        <p className="story-room__stale">
          {data.repositories.length === 0
            ? 'No repositories were visible in this window.'
            : 'This dashboard file was made before week-by-week history was kept. Run npm run analyze to add it; nothing is collected again.'}
        </p>
      )}

      {reading && (
        <section aria-labelledby="closing-question" className="closing-question">
          <div>
            <p className="closing-question__level">
              {LEVELS[reading.order]}
              {reading.reflectionQuestion && `: ${reading.title}`}
            </p>
            <h2 id="closing-question">{reading.reflectionQuestion ?? reading.title}</h2>
          </div>
          <div className="closing-question__support">
            <p>{reading.body}</p>
            {reading.caveat && <p className="closing-question__limit">What this cannot show: {reading.caveat}</p>}
            <a className="text-link" href={roomHref('system', 'insights')} onClick={navigate}>
              See every connection <ArrowRight aria-hidden="true" size={15} />
            </a>
          </div>
          <ul className="closing-question__evidence">
            {reading.evidence.map((item) => (
              <Evidence key={item} text={item} />
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Keep going" className="doors">
        <button onClick={onOpenWrapped} type="button">
          <Play aria-hidden="true" size={18} />
          <strong>Start your Wrapped</strong>
          <span>Nine short chapters, from the rhythm to the closing picture.</span>
        </button>
        <a href={roomHref('lab')} onClick={navigate}>
          <FlaskConical aria-hidden="true" size={18} />
          <strong>Visit the Lab</strong>
          <span>See how a finding is tested, and why a cleverer method was turned down.</span>
        </a>
        <button onClick={onOpenShare} type="button">
          <Share2 aria-hidden="true" size={18} />
          <strong>Share or export</strong>
          <span>A card, a caption, a short clip of this replay, or one file that opens anywhere.</span>
        </button>
      </section>

      <p className="story-room__trust">
        {publicShowcase
          ? 'Every number here is invented. No personal GitHub data.'
          : `${data.meta.coverageScore}% source coverage. ${data.summary.privateRepositories} private repositories included, and nothing leaves this computer.`}{' '}
        <a href={roomHref('sources')} onClick={navigate}>
          What it can and cannot see
        </a>
      </p>
    </div>
  )
}
