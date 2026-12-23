import { ShieldCheck } from 'lucide-react'
import type { DashboardData } from '../../shared/types'
import { CoveragePanel } from '../components/CoveragePanel'

export function SourcesRoom({ data, publicShowcase }: { data: DashboardData; publicShowcase: boolean }) {
  return (
    <section className="section-block" id="sources">
      <div className="section-heading">
        <h1>Every insight should know what it cannot see</h1>
        <p>
          {publicShowcase
            ? 'The hosted artifact keeps its synthetic boundary as visible as its results.'
            : 'Private data is useful only if its boundary is as visible as its result.'}
        </p>
      </div>
      <article className="panel coverage-wrap">
        <CoveragePanel meta={data.meta} />
      </article>
      {!publicShowcase && (
        <nav className="section-links" aria-label="Evidence surfaces">
          <a href="?view=cockpit-v2">
            <ShieldCheck size={13} aria-hidden="true" /> Coverage cockpit — the V2 coverage
            and capability boundary
          </a>
        </nav>
      )}
    </section>
  )
}
