import { Activity, GitPullRequest, Layers3 } from 'lucide-react'
import type { DashboardData, PullRequestMetric } from '../../shared/types'
import { ActivityHeatmap } from '../components/ActivityHeatmap'
import { DnaPanel } from '../components/DnaPanel'
import { InsightStack } from '../components/InsightStack'
import { LanguageLandscape } from '../components/LanguageLandscape'
import { PulseChart } from '../components/PulseChart'
import { RepoConstellation } from '../components/RepoConstellation'
import { RepoLedger } from '../components/RepoLedger'
import { SignalLab } from '../components/SignalLab'
import { compactNumber, formatDuration, percentage } from '../lib/format'
import { roomHref, SYSTEM_SECTIONS, type Navigate, type SystemSection } from './useRoom'

interface SectionProps {
  data: DashboardData
  publicShowcase: boolean
}

function PullRequestRow({ pullRequest }: { pullRequest: PullRequestMetric }) {
  const content = (
    <>
      <span className={pullRequest.mergedAt ? 'pr-status pr-status--merged' : 'pr-status'}>
        <GitPullRequest size={14} aria-hidden="true" />
      </span>
      <span>
        <strong>{pullRequest.title}</strong>
        <small>
          {pullRequest.repository} · #{pullRequest.number}
        </small>
      </span>
      <span className="change-stream__stats">
        {pullRequest.changedFiles !== undefined && <small>{pullRequest.changedFiles} files</small>}
        <strong>{pullRequest.mergedAt ? 'Merged' : pullRequest.state.toLowerCase()}</strong>
      </span>
    </>
  )

  if (!pullRequest.url) return <div className="change-stream__item">{content}</div>
  return (
    <a
      className="change-stream__item"
      href={pullRequest.url}
      rel="noreferrer"
      target="_blank"
    >
      {content}
    </a>
  )
}

function RhythmSection({ data }: SectionProps) {
  return (
    <section className="section-block" id="rhythm">
      <div className="section-heading section-heading--split">
        <div>
          <h2>The topography of your attention</h2>
        </div>
        <p>
          Visible activity rose and fell in waves. The logarithmic lens keeps singularly large
          days from erasing the quieter continuity around them.
        </p>
      </div>
      <div className="rhythm-grid">
        <article className="panel panel--wide pulse-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">Weekly pulse</span>
              <h3>Making, proposing, reviewing</h3>
            </div>
            <div className="chart-legend" aria-hidden="true">
              <span><i className="legend-commit" /> Commits</span>
              <span><i className="legend-pr" /> PRs</span>
              <span><i className="legend-review" /> Reviews</span>
            </div>
          </div>
          <PulseChart weekly={data.weekly} />
        </article>
        <article className="panel heatmap-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">Continuity map</span>
              <h3>{data.summary.activeDays} days lit up</h3>
            </div>
            <Activity size={18} aria-hidden="true" />
          </div>
          <ActivityHeatmap activity={data.activity} />
          <div className="heatmap-summary">
            <div>
              <span>Strongest month</span>
              <strong>{data.summary.strongestMonth?.month ?? 'Not enough data'}</strong>
            </div>
            <div>
              <span>Longest run</span>
              <strong>{data.summary.longestStreak} days</strong>
            </div>
          </div>
        </article>
      </div>
    </section>
  )
}

function ProjectsSection({ data, publicShowcase }: SectionProps) {
  return (
    <section className="section-block" id="projects">
      <div className="section-heading">
        <h2>A constellation, not a leaderboard</h2>
        <p>
          {publicShowcase
            ? 'The hosted constellation uses invented systems. Private markers demonstrate the local experience without exposing a real portfolio.'
            : 'Repository size reflects sustained observable engagement. Private systems are present, because leaving them out would tell the wrong story.'}
        </p>
      </div>
      <div className="project-grid">
        <article className="panel panel--constellation">
          <RepoConstellation repositories={data.repositories} />
        </article>
        <article className="panel language-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">Technical landscape</span>
              <h3>Languages around the lens</h3>
            </div>
            <Layers3 size={18} aria-hidden="true" />
          </div>
          <LanguageLandscape languages={data.languages} />
        </article>
      </div>
      <RepoLedger repositories={data.repositories} />
    </section>
  )
}

function SignalsSection({ data }: SectionProps) {
  return (
    <section className="section-block" id="signals">
      <div className="section-heading section-heading--split">
        <div>
          <h2>Go past totals. Inspect the shape of the system.</h2>
        </div>
        <p>
          Six reproducible lenses expose integration tails, change-batch shape, feedback,
          coordination, cadence, and portfolio motion. Open any method to see its formula.
        </p>
      </div>
      <SignalLab signals={data.signals} />
    </section>
  )
}

function DeliverySection({ data, publicShowcase }: SectionProps) {
  return (
    <section className="section-block" id="delivery">
      <div className="section-heading section-heading--split">
        <div>
          <h2>The shape behind the totals</h2>
        </div>
        <p>
          Six interpretable signatures describe the trace. They are lenses into working patterns,
          never a composite developer score.
        </p>
      </div>
      <article className="panel dna-panel">
        <DnaPanel archetype={data.archetype} dna={data.dna} themes={data.themes} />
      </article>
      <div className="change-stream">
        <div className="change-stream__intro">
          <span className="eyebrow">Recent authored change</span>
          <h3>A small window into the delivery stream</h3>
          <p>
            {publicShowcase
              ? 'These titles and repositories are invented to demonstrate delivery flow without publishing personal activity.'
              : 'Titles stay on this device. Bodies, diffs, filenames, and reviewer identities are not collected.'}
          </p>
        </div>
        <div className="change-stream__list">
          {data.pullRequests.slice(0, 6).map((pr) => (
            <PullRequestRow key={pr.id} pullRequest={pr} />
          ))}
        </div>
        <div className="delivery-badge">
          <span>{formatDuration(data.summary.medianMergeHours)}</span>
          <small>median observed creation → merge</small>
        </div>
      </div>
    </section>
  )
}

function ConnectionsSection({ data }: SectionProps) {
  return (
    <section className="section-block insights-section" id="insights">
      <div className="section-heading section-heading--split">
        <div>
          <h2>Facts become patterns. Patterns become hypotheses.</h2>
        </div>
        <p>
          Each card keeps its evidence and limitation attached. Higher-order connections appear
          only when independent signals align.
        </p>
      </div>
      <InsightStack insights={data.insights} />
    </section>
  )
}

const SECTIONS = {
  rhythm: RhythmSection,
  projects: ProjectsSection,
  signals: SignalsSection,
  delivery: DeliverySection,
  insights: ConnectionsSection,
} satisfies Record<SystemSection, (props: SectionProps) => React.ReactNode>

/** The same charts as before, one section at a time instead of one very long page. */
export function SystemRoom({
  data,
  navigate,
  publicShowcase,
  section,
}: SectionProps & { navigate: Navigate; section: SystemSection }) {
  const { summary } = data
  const Section = SECTIONS[section]
  const figures: Array<{ value: string; label: string; detail: string; basis: string }> = [
    {
      value: compactNumber(summary.commits),
      label: 'commits',
      detail: 'on GitHub, plus local-only ones',
      basis: 'Authored GitHub commits plus deduplicated local-only commits. Not effort or output.',
    },
    {
      value: compactNumber(summary.mergedPullRequests),
      label: 'merged pull requests',
      detail: `${percentage(summary.mergeRate)} of those opened`,
      basis: 'Authored pull requests with an observed merge time.',
    },
    {
      value: compactNumber(summary.reviews),
      label: 'reviews',
      detail: `${Math.round((summary.reviews / Math.max(1, summary.pullRequests)) * 10) / 10} per pull request opened`,
      basis: 'Submitted reviews visible to the authenticated account. Not a quality score.',
    },
    {
      value: String(summary.activeDays),
      label: 'active days',
      detail: `${summary.longestStreak} in a row at most`,
      basis: 'Calendar days with at least one visible event. This does not guess hours worked.',
    },
    {
      value: String(summary.repositories),
      label: 'repositories',
      detail: `${summary.effectiveRepositories} if attention were even`,
      basis: 'Repositories attached to commits, pull requests, reviews or issues in the window.',
    },
  ]

  return (
    <div className="system-room">
      <h1 className="sr-only">System</h1>
      <dl aria-label="Headline development statistics" className="figures">
        {figures.map(({ detail, label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <strong>{value}</strong>
              <small>{detail}</small>
            </dd>
          </div>
        ))}
      </dl>
      <details className="figures-basis">
        <summary>How these are counted</summary>
        <ul>
          {figures.map(({ basis, label }) => (
            <li key={label}>
              <strong>{label}</strong> {basis}
            </li>
          ))}
        </ul>
      </details>
      <nav aria-label="System sections" className="section-tabs">
        {SYSTEM_SECTIONS.map(({ id, label }) => (
          <a
            aria-current={section === id ? 'page' : undefined}
            href={roomHref('system', id)}
            key={id}
            onClick={navigate}
          >
            {label}
          </a>
        ))}
      </nav>
      <Section data={data} publicShowcase={publicShowcase} />
    </div>
  )
}
