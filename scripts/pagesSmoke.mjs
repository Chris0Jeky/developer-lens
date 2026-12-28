import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openBrowser, pageSession, serveBuild } from './atlasPointerSmoke.mjs'

/**
 * Opens every page in a real browser, wide and on a phone, and asks four things a component test cannot see:
 * is every control reachable where it is drawn, does the page look the same when the reader's system is set to
 * light, does any gradient heading lose its descenders, and does the page stay inside the screen.
 * It then takes the two guided journeys, Wrapped and Share Studio, by pressing what a reader presses.
 *
 *   node scripts/pagesSmoke.mjs dist [picture-directory]            the invented public page
 *   node scripts/pagesSmoke.mjs --local http://127.0.0.1:4141 [...]  the built local app, after `npm run seed:v2`
 *
 * With --local it stops unless the app is showing its invented first run, so a collected private store is never
 * pictured. It does not open the usage button's panel or its first-visit bar.
 */
const SCREENS = [
  { name: 'wide', width: 1440, height: 900, mobile: false },
  { name: 'phone', width: 390, height: 844, mobile: true },
]

const PUBLIC_PAGES = [
  { name: 'story', path: '?view=story', says: 'Where did the attention go?' },
  { name: 'system-ridges', path: '?view=system', says: 'The topography of your attention' },
  { name: 'system-console', path: '?view=system&as=console', says: 'Every week on one axis' },
  { name: 'system-dial', path: '?view=system&as=dial', says: 'Every day of the window' },
  { name: 'system-projects', path: '?view=system#projects', says: 'A constellation, not a leaderboard' },
  { name: 'system-signals', path: '?view=system#signals', says: 'Inspect the shape of the system' },
  { name: 'system-delivery', path: '?view=system#delivery', says: 'The shape behind the totals' },
  { name: 'system-connections', path: '?view=system#insights', says: 'Patterns become hypotheses' },
  { name: 'lab', path: '?view=lab', says: 'Spot the change' },
  { name: 'sources', path: '?view=sources', says: 'Every insight should know what it cannot see' },
  { name: 'atlas', path: '?view=integration-shape', says: 'Integration shape' },
  { name: 'method-trial', path: '?view=method-trial', says: 'why the simple baseline won' },
  { name: 'v2-story', path: '?demo=v2', says: 'Follow one story from fact to hypothesis' },
  { name: 'your-log', path: 'your-log.html', says: 'See your own repository as a story' },
]

const LOCAL_PAGES = [
  { name: 'local-first-run', path: '?view=story', says: 'Illustrative lens active' },
  { name: 'local-system', path: '?view=system', says: 'The topography of your attention' },
  { name: 'local-coverage-cockpit', path: '?view=cockpit-v2', says: 'Capability lifecycle' },
]

// The functions below run inside the page. ---------------------------------------------------------------------

/** Every control whose own middle belongs to something else, so that a press there would miss it. */
export function coveredControls() {
  const layers = document.querySelectorAll('[aria-modal="true"]')
  const layer = layers[layers.length - 1] ?? document
  // The usage button stands over every layer, so it is always a possible cover and always a control.
  const controls = [...layer.querySelectorAll('a[href], button, summary, input, select, textarea'), ...document.querySelectorAll('.pb-pill')]
  const name = (element) => (element.getAttribute('aria-label') || element.textContent || element.tagName).trim().replace(/\s+/gu, ' ').slice(0, 60)
  const covered = []
  for (const control of controls) {
    // The replay moves its lights over each other; scripts/skySmoke.mjs follows those frame by frame.
    if (control.disabled || control.matches('.sky__light') || control.closest('[inert], [aria-hidden="true"]')) continue
    // What a closed "details" holds is laid out but not shown.
    if (getComputedStyle(control).pointerEvents === 'none' || !control.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    const box = [...control.getClientRects()].find(({ width, height }) => width > 1 && height > 1)
    if (!box) continue
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const hit = document.elementFromPoint(x, y)
    if (hit && (control.contains(hit) || (hit.closest('label') && hit.closest('label') === control.closest('label')))) continue
    covered.push(hit ? `"${name(control)}" lies under ${hit.tagName.toLowerCase()}.${hit.getAttribute('class') ?? ''}` : `"${name(control)}" cannot be brought on screen`)
  }
  window.scrollTo({ top: 0, behavior: 'instant' })
  return [...new Set(covered)]
}

/** The colours of everything on the page, in document order. */
export function paint() {
  return [...document.body.querySelectorAll('*')].map((element) => {
    const { color, backgroundColor, backgroundImage, borderTopColor, fill, stroke } = getComputedStyle(element)
    return [element.getAttribute('class') ?? element.tagName, [color, backgroundColor, backgroundImage, borderTopColor, fill, stroke].join(' | ')]
  })
}

/** Headings painted through their letters stop at the edge of their box, and so does the tail of a "g". */
export function clippedHeadings() {
  const pen = document.createElement('canvas').getContext('2d')
  return [...document.body.querySelectorAll('*')].filter((element) => getComputedStyle(element).backgroundClip === 'text' && element.textContent.trim()).flatMap((element) => {
    const style = getComputedStyle(element)
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const { actualBoundingBoxDescent: tail, fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('gjpqy')
    const room = (Number.parseFloat(style.lineHeight) - up - down) / 2 + down + Number.parseFloat(style.paddingBottom)
    return room + 0.5 < tail ? [`"${element.textContent.trim()}" is cut ${(tail - room).toFixed(1)}px short`] : []
  })
}

/** Scrolls through the page so that everything which appears on the way has appeared. */
export async function readThrough() {
  const pause = (ms) => new Promise((done) => setTimeout(done, ms))
  for (let top = 0; top < document.documentElement.scrollHeight; top += innerHeight / 2) {
    window.scrollTo({ top, behavior: 'instant' })
    await pause(60)
  }
  window.scrollTo({ top: 0, behavior: 'instant' })
  await pause(500)
}

/** The usage script stays silent here, so its closed button is stood in for, as observatory/pulseboard.js draws it. */
export function standInForUsageButton() {
  document.body.append(Object.assign(document.createElement('button'), { className: 'pb-pill', type: 'button', textContent: 'Beta',
    style: 'font:inherit;font-size:13px;line-height:1.4;padding:2px 12px;border:1px solid #fbbf24;border-radius:999px;color:#f9fafb;background:#1f2937;position:fixed;left:12px;bottom:12px;z-index:2147483000' }))
}

// --------------------------------------------------------------------------------------------------------------

const call = (page, fn, timeoutMs) => page.evaluate(`(${fn.toString()})()`, timeoutMs)

async function openPage(browser, address, screen, allows) {
  const page = await pageSession(browser, address.origin, screen.width, allows)
  await page.send('Emulation.setDeviceMetricsOverride', { width: screen.width, height: screen.height, deviceScaleFactor: 1, mobile: screen.mobile })
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
  const errors = []
  const listen = ({ method, params, sessionId }) => {
    if (sessionId !== page.sessionId) return
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(({ value, description }) => value ?? description).join(' '))
  }
  browser.listeners.add(listen)
  await page.send('Page.navigate', { url: address.href })
  return { ...page, errors, close: async () => { browser.listeners.delete(listen); await page.close() } }
}

const ready = (says) => `document.readyState === 'complete' && document.fonts.status === 'loaded' && document.body.textContent.includes(${JSON.stringify(says)})`

async function picture(page, directory, name) {
  if (!directory) return
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x: 0, y: 0, scale: 1, ...await page.evaluate(`({ width: innerWidth, height: document.querySelector('[aria-modal="true"]') ? innerHeight : Math.max(innerHeight, document.documentElement.scrollHeight) })`) } }, 30_000)
  await writeFile(join(directory, `${name}.png`), Buffer.from(data, 'base64'))
}

/** Presses the middle of a control with the mouse, and only if the control is really there. */
async function press(page, label, selector) {
  const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].at(-1)`
  await page.poll(`Boolean(${find}) && !${find}.disabled`)
  const at = await page.evaluate(`(async () => {
    const control = ${find}
    control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const box = control.getBoundingClientRect()
    const x = box.left + box.width / 2, y = box.top + box.height / 2
    return { x, y, hit: control.contains(document.elementFromPoint(x, y)) }
  })()`)
  assert.ok(at.hit, `${label}: a press would miss it`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 })
  }
}

async function inspect(page, faults, label) {
  for (const fault of await call(page, coveredControls, 30_000)) faults.push(`${label}: ${fault}`)
  for (const fault of await call(page, clippedHeadings)) faults.push(`${label}: ${fault}`)
  const wide = await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
  if (wide > 1) faults.push(`${label}: the page is ${wide}px wider than the screen`)
}

async function walkPages(browser, { base, pages, allows, usageButton, pictures, faults }) {
  for (const screen of SCREENS) {
    for (const { name, path, says } of pages) {
      const label = `${name} (${screen.name})`
      const page = await openPage(browser, new URL(path, base), screen, allows)
      try {
        await page.poll(ready(says)).catch(() => { throw new Error(`${label} never said "${says}"`) })
        if (usageButton && !path.startsWith('your-log')) await call(page, standInForUsageButton)
        await call(page, readThrough, 60_000)
        await picture(page, pictures, `${screen.name}-${name}`)
        await inspect(page, faults, label)
        const dark = await call(page, paint)
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
        await page.evaluate('new Promise((done) => setTimeout(done, 400))')
        const light = await call(page, paint)
        assert.equal(light.length, dark.length, `${label}: the page was still changing`)
        const repainted = [...new Set(light.filter(([, colours], index) => colours !== dark[index][1]).map(([element]) => element))]
        if (repainted.length) {
          faults.push(`${label}: a light system setting repaints ${repainted.length} kinds of element, first .${repainted[0]}`)
          await picture(page, pictures, `${screen.name}-${name}-light-system`)
        }
        for (const error of page.errors) faults.push(`${label}: the browser reported ${error}`)
      } catch (error) { faults.push(error.message.startsWith(label) ? error.message : `${label}: ${error.message}`) } finally { await page.close() }
    }
  }
}

/** Wrapped from the first chapter to the last and one back, then Share Studio, pressing only what is drawn. */
async function walkJourneys(browser, { base, pictures, faults }) {
  for (const screen of SCREENS) {
    const page = await openPage(browser, new URL('?view=system', base), screen)
    const step = async (label, work) => {
      try { await work() } catch (error) { throw new Error(`${label} (${screen.name}): ${error.message}`, { cause: error }) }
    }
    try {
      await page.poll(ready('The topography of your attention'))
      await call(page, standInForUsageButton)
      for (const view of ['console', 'dial']) {
        await step(`Rhythm as ${view}`, async () => {
          await press(page, view, `.view-switch a[href*="as=${view}"]`)
          await page.poll(`location.search.includes('as=${view}')`)
        })
      }
      await step('Back to Story', async () => {
        await press(page, 'the Story room', '.room-nav a[href*="view=story"]')
        await page.poll(ready('Start your Wrapped'))
      })
      await step('Wrapped', async () => {
        await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Start your Wrapped')).setAttribute('data-start', '')`)
        await press(page, 'Start your Wrapped', '[data-start]')
        const titles = new Set()
        for (let chapter = 1; chapter <= 9; chapter += 1) {
          await page.poll(`document.querySelector('.wrapped__position')?.textContent.includes('0${chapter} / 09')`)
          // One chapter leaves before the next one arrives.
          await page.evaluate('new Promise((done) => setTimeout(done, 1_000))')
          titles.add(await page.evaluate(`document.querySelector('.wrapped__stage h2').textContent`))
          await inspect(page, faults, `Wrapped chapter ${chapter} (${screen.name})`)
          await picture(page, pictures, `${screen.name}-wrapped-${chapter}`)
          if (chapter < 9) await press(page, 'Next', '.wrapped__controls button:last-child')
        }
        assert.equal(titles.size, 9, `${titles.size} different chapters`)
      })
      await step('One chapter back', async () => {
        await press(page, 'Previous', '.wrapped__controls button:first-child')
        await page.poll(`document.querySelector('.wrapped__position').textContent.includes('08 / 09')`)
      })
      await step('Share Studio', async () => {
        await press(page, 'Share chapter', '.wrapped__share')
        await page.poll(`document.querySelector('.share-preview__card') !== null`)
        await page.evaluate('new Promise((done) => setTimeout(done, 1_000))')
        await inspect(page, faults, `Share Studio (${screen.name})`)
        await picture(page, pictures, `${screen.name}-share-studio`)
        const card = await page.evaluate(`(() => {
          const card = document.querySelector('.share-preview__card').getBoundingClientRect()
          const figures = document.querySelector('.share-preview__metrics').getBoundingClientRect()
          return Math.round(figures.bottom - (card.bottom - 12))
        })()`)
        if (card > 0) faults.push(`Share Studio (${screen.name}): the card's figures run ${card}px over its frame`)
        await press(page, 'Close', '.share-studio__header button')
        await page.poll(`document.querySelector('.share-preview__card') === null`)
      })
      for (const error of page.errors) faults.push(`Journeys (${screen.name}): the browser reported ${error}`)
    } catch (error) { faults.push(error.message) } finally { await page.close() }
  }
}

/** Stops unless the local app says that what it shows is invented. Asked from its own page, because it answers no one else. */
export async function requireInventedData(page) {
  await page.poll(`document.readyState === 'complete' && location.protocol.startsWith('http')`)
  const mode = await page.evaluate(`fetch('/api/dashboard').then((answer) => answer.ok ? answer.json() : {}).then((body) => body?.meta?.mode ?? 'unknown')`)
  if (mode !== 'demo') throw new Error('the local app is not showing its invented first run, so nothing was checked or pictured')
}

export async function runPagesSmoke({ directory = 'dist', local, pictures } = {}) {
  if (pictures) await mkdir(pictures, { recursive: true })
  const build = local ? undefined : await serveBuild(directory)
  const browser = await openBrowser().catch(async (error) => { await build?.close(); throw error })
  const faults = []
  try {
    if (local) {
      const { origin } = new URL(local)
      const page = await openPage(browser, new URL(origin), SCREENS[0], () => true)
      try { await requireInventedData(page) } finally { await page.close() }
      await walkPages(browser, { base: `${origin}/`, pages: LOCAL_PAGES, allows: () => true, pictures, faults })
    } else {
      const base = `${build.origin}/developer-lens/`
      await walkPages(browser, { base, pages: PUBLIC_PAGES, usageButton: true, pictures, faults })
      await walkJourneys(browser, { base, pictures, faults })
    }
  } catch (error) { faults.push(error.message) } finally { try { await browser.close() } finally { await build?.close() } }
  return faults
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2)
  const local = args[0] === '--local' ? args.splice(0, 2)[1] : undefined
  const directory = local ? undefined : args.shift()
  runPagesSmoke({ directory, local, pictures: args[0] }).then((faults) => {
    if (faults.length) {
      console.error(`Page check found ${faults.length} faults:\n- ${faults.join('\n- ')}`)
      process.exitCode = 1
    } else console.log(`Page check: ${(local ? LOCAL_PAGES : PUBLIC_PAGES).length} pages on ${SCREENS.length} screens, every control reachable${local ? '' : ', both journeys walked'}.`)
  }).catch((error) => { console.error(`Page check failed: ${error.message}`); process.exitCode = 1 })
}
