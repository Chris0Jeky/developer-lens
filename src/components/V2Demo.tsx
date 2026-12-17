import { ArrowDown, ArrowUpRight, FlaskConical, Layers3, ShieldCheck, Sparkles } from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { InsightStack } from './InsightStack'
import { LensLogo } from './LensLogo'
import { V2StoryPath } from './V2StoryPath'
import { V2_DEMO_INSIGHTS, V2_DEMO_PAYLOAD } from '../../shared/v2Demo'
import './V2Demo.css'

/**
 * The offline V2 "evidence lab" hero graphic: visible events enter from the left, pass through one
 * deterministic lens, and leave as three separated epistemic layers (observed, derived,
 * hypothesis). Purely decorative (`aria-hidden`): the story path below carries the same distinction
 * in shape, code and text, so nothing here is the only channel for a claim.
 */
function EvidencePrism() {
  const followPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const bounds = event.currentTarget.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--prism-tilt-x', `${(-y * 5).toFixed(2)}deg`)
    event.currentTarget.style.setProperty('--prism-tilt-y', `${(x * 7).toFixed(2)}deg`)
  }

  const resetPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.removeProperty('--prism-tilt-x')
    event.currentTarget.style.removeProperty('--prism-tilt-y')
  }

  return (
    <div
      aria-hidden="true"
      className="v2-prism"
      onPointerLeave={resetPointer}
      onPointerMove={followPointer}
    >
      <div className="v2-prism__scene">
        <div className="v2-prism__halo" />
        <div className="v2-prism__orbit v2-prism__orbit--outer" />
        <div className="v2-prism__orbit v2-prism__orbit--mid" />
        <div className="v2-prism__orbit v2-prism__orbit--inner" />
        <svg className="v2-prism__graphic" focusable="false" viewBox="0 0 560 520">
          <defs>
            <linearGradient id="v2PrismSurface" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f4eeff" stopOpacity="0.42" />
              <stop offset="42%" stopColor="#b89bff" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#58e6be" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id="v2BeamObs" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#58e6be" stopOpacity="0" />
              <stop offset="55%" stopColor="#58e6be" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#9ff5df" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="v2BeamDet" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#b89bff" stopOpacity="0" />
              <stop offset="55%" stopColor="#b89bff" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#ddd0ff" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="v2BeamHyp" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ff8ca3" stopOpacity="0" />
              <stop offset="55%" stopColor="#ff8ca3" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#ffc2d0" stopOpacity="0.95" />
            </linearGradient>
            <radialGradient id="v2PrismCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="38%" stopColor="#d9caff" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#8d6adf" stopOpacity="0" />
            </radialGradient>
            <filter id="v2PrismGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g className="v2-prism__grid" aria-hidden="true">
            <circle cx="280" cy="260" r="228" />
            <circle cx="280" cy="260" r="174" />
            <circle cx="280" cy="260" r="118" />
            <path d="M40 260 H520 M280 22 V498" />
          </g>

          <g className="v2-prism__incoming">
            <path className="v2-prism__beam v2-prism__beam--obs" d="M18 162 C104 162, 138 228, 214 244" />
            <path className="v2-prism__beam v2-prism__beam--det" d="M18 260 C96 260, 140 260, 206 260" />
            <path className="v2-prism__beam v2-prism__beam--hyp" d="M18 358 C104 358, 138 292, 214 276" />
            <circle className="v2-prism__spark v2-prism__spark--obs" cx="110" cy="162" r="3" />
            <circle className="v2-prism__spark v2-prism__spark--det" cx="86" cy="260" r="3" />
            <circle className="v2-prism__spark v2-prism__spark--hyp" cx="122" cy="358" r="3" />
          </g>

          <g className="v2-prism__crystal">
            <path
              className="v2-prism__facet v2-prism__facet--body"
              d="M280 168 L362 260 L280 352 L198 260 Z"
              fill="url(#v2PrismSurface)"
              stroke="rgba(236, 230, 255, 0.46)"
              strokeWidth="1.3"
            />
            <path
              className="v2-prism__facet v2-prism__facet--inner"
              d="M280 206 L326 260 L280 314 L234 260 Z"
              fill="rgba(11, 13, 26, 0.58)"
              stroke="rgba(216, 203, 255, 0.34)"
              strokeWidth="1"
            />
            <path className="v2-prism__edge" d="M280 168 L280 352 M198 260 L362 260" />
            <path className="v2-prism__edge v2-prism__edge--soft" d="M198 260 L280 206 L362 260 L280 314 Z" />
            <circle cx="280" cy="260" r="52" fill="url(#v2PrismCore)" filter="url(#v2PrismGlow)" />
            <circle className="v2-prism__core-dot" cx="280" cy="260" r="5.5" />
            <circle className="v2-prism__core-ring" cx="280" cy="260" r="24" />
          </g>

          <g className="v2-prism__outgoing">
            <path className="v2-prism__beam v2-prism__beam--obs" d="M340 238 C408 216, 440 168, 548 156" />
            <path className="v2-prism__beam v2-prism__beam--det" d="M354 260 C420 260, 464 260, 548 260" />
            <path className="v2-prism__beam v2-prism__beam--hyp" d="M340 282 C408 304, 440 352, 548 364" />
          </g>

          <g className="v2-prism__particles">
            <circle cx="154" cy="96" r="2" />
            <circle cx="412" cy="72" r="1.6" />
            <circle cx="446" cy="430" r="2.2" />
            <circle cx="126" cy="440" r="1.5" />
            <circle cx="478" cy="118" r="1.4" />
            <circle cx="72" cy="306" r="1.6" />
          </g>
        </svg>

        <div className="v2-prism__chips">
          <span className="v2-prism__chip v2-prism__chip--obs">
            <i>OBS</i>
            <span>
              <strong>Counted events</strong>
              <small>Directly visible records</small>
            </span>
          </span>
          <span className="v2-prism__chip v2-prism__chip--det">
            <i>DET</i>
            <span>
              <strong>Reproducible link</strong>
              <small>Derived from visible fields</small>
            </span>
          </span>
          <span className="v2-prism__chip v2-prism__chip--hyp">
            <i>HYP</i>
            <span>
              <strong>Open question</strong>
              <small>Bounded interpretation</small>
            </span>
          </span>
        </div>
      </div>
      <p className="v2-prism__caption">
        Visible events in. Three clearly separated evidence layers out.
      </p>
    </div>
  )
}

export function V2Demo() {
  return (
    <div className="app v2-lab" id="top">
      <div className="ambient ambient--one" aria-hidden="true" />
      <div className="ambient ambient--two" aria-hidden="true" />
      <div className="v2-lab__aurora" aria-hidden="true" />
      <header className="app-header">
        <a className="brand-link" href="#top">
          <LensLogo />
        </a>
        <div className="app-header__actions">
          <span className="local-pill local-pill--public">
            <Sparkles size={12} aria-hidden="true" /> Public V2 demo
          </span>
        </div>
      </header>

      <div className="demo-banner">
        <Sparkles size={15} aria-hidden="true" />
        <span>
          Invented C0 story · public_showcase.v1 · no account, repository, or local-history input.
        </span>
      </div>

      <main>
        <section className="hero-section v2-lab__hero">
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow"><span className="status-dot" /> Synthetic evidence lab</span>
            <h1>{V2_DEMO_PAYLOAD.title}</h1>
            <p className="hero-lede">{V2_DEMO_PAYLOAD.summary}</p>
            <div className="v2-lab__hero-metrics" aria-label="Synthetic story at a glance">
              <span>
                <strong>3</strong>
                <small>evidence layers</small>
              </span>
              <span>
                <strong>3</strong>
                <small>bound insights</small>
              </span>
              <span>
                <strong>C0</strong>
                <small>privacy boundary</small>
              </span>
            </div>
            <div className="hero-actions">
              <a className="primary-button v2-lab__cta" href="#insights">
                Read the evidence story <ArrowDown size={15} aria-hidden="true" />
              </a>
              <a className="text-button" href="?view=integration-shape">
                See a full evidence walk <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
            <div className="hero-trust">
              <span><ShieldCheck size={14} aria-hidden="true" /> Strict C0 fields only</span>
              <span><Sparkles size={13} aria-hidden="true" /> No private history is read</span>
            </div>
          </div>
          <EvidencePrism />
        </section>

        <section className="section-block insights-section v2-lab__story" id="insights">
          <div className="section-heading section-heading--split">
            <div>
              <span className="eyebrow">V2 · Evidence layers</span>
              <h2>Follow one story from fact to hypothesis.</h2>
            </div>
            <p>{V2_DEMO_PAYLOAD.boundary}</p>
          </div>
          <V2StoryPath insights={V2_DEMO_INSIGHTS} />

          <div className="v2-lab__cards-heading">
            <div>
              <span className="eyebrow">Full evidence cards</span>
              <h3>Filter by layer, then read each claim with its limit attached.</h3>
            </div>
            <span className="v2-lab__legend">
              <i className="v2-lab__shape v2-lab__shape--obs" aria-hidden="true" /> Observed
              <i className="v2-lab__shape v2-lab__shape--det" aria-hidden="true" /> Derived
              <i className="v2-lab__shape v2-lab__shape--hyp" aria-hidden="true" /> Hypothesis
            </span>
          </div>
          <InsightStack insights={V2_DEMO_INSIGHTS} />
          <p className="section-heading__note v2-lab__closing">
            <FlaskConical size={16} aria-hidden="true" />
            <span>{V2_DEMO_PAYLOAD.closingCaveat}</span>
          </p>
        </section>
      </main>

      <footer className="app-footer v2-lab__footer">
        <LensLogo />
        <p>Invented C0 artifact · public_showcase.v1 · deterministic and reproducible.</p>
        <a href="?view=method-trial">
          <Layers3 size={14} aria-hidden="true" /> Read the frozen Method Trial
        </a>
      </footer>
    </div>
  )
}
