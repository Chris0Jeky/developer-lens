import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { CodeXml, FlaskConical, Layers3, Lock, ShieldCheck, Sparkles, Telescope } from 'lucide-react'
import type { RangeKey } from '../shared/types'
import './App.css'
import './rooms/rooms.css'
import { LensLogo } from './components/LensLogo'
import { useDashboard } from './hooks/useDashboard'
import type { ShareContext } from './lib/sharePayload'
import { showcaseRoute, showcaseStoryOpened } from './lib/showcaseUsage'
import { LabRoom } from './rooms/LabRoom'
import { StoryRoom } from './rooms/StoryRoom'
import { rememberVisit, roomHref, useRoom, type Navigate, type Room } from './rooms/useRoom'

function RangeSwitch({ range, onChange }: { range: RangeKey; onChange: (range: RangeKey) => void }) {
  return (
    <div className="range-switch" aria-label="Analysis range">
      <button
        aria-pressed={range === '6m'}
        className={range === '6m' ? 'is-active' : ''}
        onClick={() => onChange('6m')}
        type="button"
      >
        6 months
      </button>
      <button
        aria-pressed={range === '12m'}
        className={range === '12m' ? 'is-active' : ''}
        onClick={() => onChange('12m')}
        type="button"
      >
        1 year
      </button>
    </div>
  )
}

function LoadingState() {
  return (
    <main className="loading-state">
      <div className="loading-lens" aria-hidden="true"><span /></div>
      <h1>Bringing the pattern into focus…</h1>
    </main>
  )
}

const ROOMS = [
  { room: 'story', label: 'Story', Icon: Telescope },
  { room: 'system', label: 'System', Icon: Layers3 },
  { room: 'lab', label: 'Lab', Icon: FlaskConical },
  { room: 'sources', label: 'Sources', Icon: ShieldCheck },
] as const satisfies ReadonlyArray<{ room: Room; label: string; Icon: typeof Telescope }>

function RoomNav({ current, navigate }: { current: Room; navigate: Navigate }) {
  return (
    <nav aria-label="Rooms" className="room-nav">
      {ROOMS.map(({ Icon, label, room }) => (
        <a
          aria-current={current === room ? 'page' : undefined}
          href={roomHref(room)}
          key={room}
          onClick={navigate}
        >
          <Icon aria-hidden="true" size={17} />
          {label}
        </a>
      ))}
    </nav>
  )
}

const RUN_IT_YOURSELF_URL = 'https://github.com/Chris0Jeky/developer-lens#private-local-lens'

const SystemRoom = lazy(() =>
  import('./rooms/SystemRoom').then((module) => ({ default: module.SystemRoom })),
)
const SourcesRoom = lazy(() =>
  import('./rooms/SourcesRoom').then((module) => ({ default: module.SourcesRoom })),
)
const ShareStudio = lazy(() =>
  import('./components/ShareStudio').then((module) => ({ default: module.ShareStudio })),
)
const WrappedExperience = lazy(() =>
  import('./components/WrappedExperience').then((module) => ({ default: module.WrappedExperience })),
)

function DashboardApp() {
  const { keepWeek, navigate, picture, room, section, week } = useRoom()
  const [range, setRange] = useState<RangeKey>('6m')
  const [wrappedLoaded, setWrappedLoaded] = useState(false)
  const [wrappedOpen, setWrappedOpen] = useState(false)
  const [shareLoaded, setShareLoaded] = useState(false)
  const [shareContext, setShareContext] = useState<ShareContext | null>(null)
  const { data, error, loading } = useDashboard(range)
  // Showcase usage events fire only for the synthetic public-demo dataset (src/lib/showcaseUsage.ts).
  const publicDemoData = data?.meta.privacy === 'public-demo'
  const privateData = data?.meta.mode === 'private'
  useEffect(() => {
    if (privateData) rememberVisit()
  }, [privateData])
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    // A link inside the room that just closed took the focus with it.
    if (document.activeElement === document.body) main.current?.focus({ preventScroll: true })
  }, [room])
  const openWrapped = useCallback(() => {
    setWrappedLoaded(true)
    setWrappedOpen(true)
    showcaseStoryOpened(publicDemoData, range)
  }, [publicDemoData, range])
  const closeWrapped = useCallback(() => {
    setWrappedOpen(false)
    showcaseRoute(publicDemoData, 'home')
  }, [publicDemoData])
  const openShare = useCallback(
    (context: ShareContext) => {
      setShareLoaded(true)
      setShareContext(context)
      showcaseRoute(publicDemoData, 'share')
    },
    [publicDemoData],
  )
  const closeShare = useCallback(() => {
    setShareContext(null)
    showcaseRoute(publicDemoData, wrappedOpen ? 'story' : 'home')
  }, [publicDemoData, wrappedOpen])
  const publicShowcase = publicDemoData || import.meta.env.VITE_STATIC_DEMO === 'true'

  return (
    <div className={`app app--${room}`} id="top">
      <header className="app-header">
        <a aria-label="Developer Lens, Story" className="brand-link" href={roomHref('story')} onClick={navigate}>
          <LensLogo />
        </a>
        <RoomNav current={room} navigate={navigate} />
        <div className="app-header__actions">
          {room !== 'sources' && <RangeSwitch onChange={setRange} range={range} />}
          <span className="local-pill">
            {publicShowcase ? (
              <Sparkles size={12} aria-hidden="true" />
            ) : (
              <Lock size={12} aria-hidden="true" />
            )}
            {publicShowcase ? 'Public demo' : 'Local only'}
          </span>
        </div>
      </header>

      {loading && !data && <LoadingState />}
      {error && !data && (
        <main className="error-state">
          <ShieldCheck size={34} aria-hidden="true" />
          <span className="eyebrow">
            {publicShowcase ? 'The showcase file is unavailable' : 'The private API is offline'}
          </span>
          <h1>
            {publicShowcase
              ? 'The synthetic showcase could not come into focus.'
              : 'Your data stayed private. The viewer needs its local service.'}
          </h1>
          <p>{error}</p>
        </main>
      )}

      {data && (
        <>
          {data.meta.mode === 'demo' && (
            <div className="demo-banner">
              <Sparkles size={15} aria-hidden="true" />
              {publicShowcase ? (
                <span>
                  Every project and event below is invented.{' '}
                  {/* Only the public build carries that page. */}
                  {import.meta.env.MODE === 'showcase' && (
                    <>
                      <a href="your-log.html">Try your own Git log</a> or{' '}
                    </>
                  )}
                  <a href={RUN_IT_YOURSELF_URL} rel="noreferrer" target="_blank">
                    {import.meta.env.MODE === 'showcase' ? 'install the tool' : 'Run it on your repositories'}
                  </a>
                  .
                </span>
              ) : (
                <span>
                  Illustrative lens active. Run <code>npm run collect</code> for your private story.
                </span>
              )}
            </div>
          )}
          <main aria-label={ROOMS.find((entry) => entry.room === room)?.label} ref={main} tabIndex={-1}>
            {room === 'story' && (
              <StoryRoom
                covered={wrappedOpen || shareContext !== null}
                data={data}
                navigate={navigate}
                onOpenShare={() => openShare({ kind: 'overview' })}
                onOpenWrapped={openWrapped}
                publicShowcase={publicShowcase}
              />
            )}
            {room === 'lab' && <LabRoom data={data} />}
            <Suspense fallback={null}>
              {room === 'system' && (
                <SystemRoom
                  data={data}
                  keepWeek={keepWeek}
                  navigate={navigate}
                  picture={picture}
                  publicShowcase={publicShowcase}
                  section={section}
                  week={week}
                />
              )}
              {room === 'sources' && <SourcesRoom data={data} publicShowcase={publicShowcase} />}
            </Suspense>
          </main>

          <footer className="app-footer">
            <LensLogo />
            <p>
              A local reflection on development—not a measure of productivity, quality, or human value.
            </p>
            <a
              href={
                publicShowcase
                  ? 'https://github.com/Chris0Jeky/developer-lens'
                  : 'https://github.com'
              }
              rel="noreferrer"
              target="_blank"
            >
              <CodeXml size={15} aria-hidden="true" />{' '}
              {publicShowcase
                ? 'View the AGPL-3.0-only source and generate your private lens'
                : 'Data sourced through your authenticated GitHub CLI'}
            </a>
          </footer>

          {wrappedLoaded && (
            <Suspense fallback={null}>
              <WrappedExperience
                data={data}
                onClose={closeWrapped}
                onShare={openShare}
                open={wrappedOpen}
                suspended={Boolean(shareContext)}
              />
            </Suspense>
          )}
          {shareLoaded && (
            <Suspense fallback={null}>
              <ShareStudio
                context={shareContext ?? { kind: 'overview' }}
                data={data}
                onClose={closeShare}
                open={Boolean(shareContext)}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The four non-default routes are lazy so the dashboard's chunk carries only the dashboard.
 * Each is a whole surface with its own dependency subtree — the V2 story, the coverage cockpit,
 * and the Atlas with the Evidence Drawer behind it — and a visitor loads exactly one of the four.
 * Statically importing all of them put every surface in one chunk that everyone downloaded.
 */
const V2Demo = lazy(() => import('./components/V2Demo').then((module) => ({ default: module.V2Demo })))
const CoverageCockpitV2Route = lazy(() =>
  import('./components/CoverageCockpitV2').then((module) => ({ default: module.CoverageCockpitV2Route })),
)
const IntegrationShapeAtlasRoute = lazy(() =>
  import('./components/IntegrationShapeAtlas').then((module) => ({ default: module.IntegrationShapeAtlasRoute })),
)
const MethodTrialRoute = lazy(() =>
  import('./components/MethodTrialRoute').then((module) => ({ default: module.MethodTrialRoute })),
)

/**
 * Deliberately blank rather than a spinner. Each route renders its own honest loading state once
 * its chunk arrives, and a second, different loading treatment in front of that would be a claim
 * about progress this boundary cannot make.
 */
function RouteFallback() {
  return <div className="app" id="top" aria-busy="true" />
}

function App() {
  const route = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search)
  const lazyRoute =
    route?.get('demo') === 'v2' ? (
      <V2Demo />
    ) : route?.get('view') === 'cockpit-v2' ? (
      <CoverageCockpitV2Route />
    ) : route?.get('view') === 'integration-shape' ? (
      <IntegrationShapeAtlasRoute />
    ) : route?.get('view') === 'method-trial' ? (
      <MethodTrialRoute />
    ) : null

  if (lazyRoute === null) return <DashboardApp />
  return <Suspense fallback={<RouteFallback />}>{lazyRoute}</Suspense>
}

export default App
