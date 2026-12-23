import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openBrowser, pageSession, serveBuild } from './atlasPointerSmoke.mjs'

const day = (weeksAgo) => new Date(Date.now() - weeksAgo * 7 * 86_400_000).toISOString().slice(0, 10)
const commit = (weeksAgo, ...paths) => `day ${day(weeksAgo)}/\n\n${paths.join('\n')}\n`

/** Invented, and written to misbehave: markup, script addresses, hidden characters, impossible dates. */
const HOSTILE_LOG = [
  commit(20, '<img src=/developer-lens/stolen onerror="window.hacked=1">/a', 'canary-folder/a'),
  commit(12, '<script>window.hacked=1</script>/a', 'javascript:window.hacked=1/a'),
  commit(8, '"><iframe src=https://example.invalid/canary-folder>/a', '__proto__/a', `${'x'.repeat(5_000)}/a`),
  commit(3, '\u202Egnp.exe/a', 'https://example.invalid/canary-folder', 'canary-folder/b'),
  'day 9999-12-31/\n\nfuture/a\nday 2026-02-31/\n\nnever/a\n',
  commit(0, 'canary-folder/c', 'docs/a'),
].join('')

/** Everything a page can keep, read inside the page. */
const KEPT = `(async () => ({
  local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie, name: window.name,
  history: JSON.stringify(history.state), databases: await indexedDB.databases(), caches: await caches.keys(),
  workers: (await navigator.serviceWorker.getRegistrations()).length, address: location.href,
}))()`

/** Notes every attempt to keep something, also one that is undone before anybody looks. */
const WATCH = `for (const [owner, names] of [[Storage.prototype, ['setItem']], [History.prototype, ['pushState', 'replaceState']], [IDBFactory.prototype, ['open']], [CacheStorage.prototype, ['open']]]) {
  for (const name of names) { const real = owner[name]; owner[name] = function (...all) { window.refusals.push(name); return real.apply(this, all) } }
}`
/** A year, or a week as the page itself labels it. */
const DATE = /\d{4}|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/u
/** A clip runs 13 seconds; after this long a recording that Clear failed to end has saved its file. */
const CLIP_MS = 16_000

/** The three ways a visitor can hand over a log. */
const file = `const data = new DataTransfer(); data.items.add(new File([log], 'canary-name.txt', { type: 'text/plain' }))`
const WAYS = {
  paste: `const data = new DataTransfer(); data.setData('text/plain', log)
    document.querySelector('textarea').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))`,
  file: `${file}; const input = document.querySelector('input[type=file]'); input.files = data.files
    input.dispatchEvent(new Event('change', { bubbles: true }))`,
  drop: `${file}; for (const type of ['dragover', 'drop']) {
    document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data })) }`,
}

export async function runOwnLogSmoke(directory = 'dist') {
  const build = await serveBuild(directory)
  const browser = await openBrowser().catch(async (error) => { await build.close(); throw error })
  const page = await pageSession(browser, build.origin, 375)
  const requests = []
  const saves = []
  let finished = 0
  const saved = await mkdtemp(join(tmpdir(), 'lens-own-clip-'))
  // The browser asks for the page's icon when it likes, once or again. That exact address carries nothing.
  const icon = `${build.origin}/developer-lens/favicon.svg`
  const asked = () => [...new Set(requests)].filter((url) => url !== icon).sort()
  const listen = ({ method, params }) => {
    if (method === 'Network.requestWillBeSent') requests.push(params.request.url)
    if (method === 'Network.webSocketCreated') requests.push(params.url)
    if (method === 'Browser.downloadWillBegin') saves.push(params)
    if (method === 'Browser.downloadProgress' && params.state === 'completed') finished += 1
  }
  browser.listeners.add(listen)
  try {
    const address = `${build.origin}/developer-lens/your-log.html`
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: saved, eventsEnabled: true })
    // A request the policy stops never reaches the network, but the page must not even try.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.refusals = []; ${WATCH}; window.drawn = []; const write = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (...all) { window.drawn.push(all[0]); return write.apply(this, all) }; addEventListener('securitypolicyviolation', ({ effectiveDirective }) => window.refusals.push(effectiveDirective))` })
    await page.send('Page.navigate', { url: address })
    await page.poll(`document.readyState === 'complete' && document.querySelector('textarea') !== null`)
    const nothing = { local: {}, session: {}, cookie: '', name: '', history: 'null', databases: [], caches: [], workers: 0, address }
    /** After every step: no request but the page's own files on a reload, nothing tried, nothing kept. */
    const silent = async (step, loads = []) => {
      await page.evaluate(`new Promise((done) => setTimeout(done, 500))`)
      assert.deepEqual(asked(), loads, `${step}: a request was made`)
      assert.deepEqual(await page.evaluate(`window.refusals`), [], `${step}: the page tried something its policy refuses`)
      assert.deepEqual(await page.evaluate(KEPT), nothing, `${step}: something was stored, or the address changed`)
    }
    const load = async (way) => {
      await page.evaluate(`(() => { const log = ${JSON.stringify(HOSTILE_LOG)}; ${WAYS[way]} })()`)
      await page.poll(`document.querySelector('[data-testid="sky-stage"]') !== null`)
      assert.match(await page.evaluate(`document.querySelector('[data-testid="sky-stage"]').textContent`), /canary-folder/u)
    }
    const gone = async (step) => assert.doesNotMatch(await page.evaluate(`document.documentElement.outerHTML`), /canary/u, `${step} left something behind`)
    const own = asked()
    // The usage script is never asked for, and no script that did load can name it.
    assert.deepEqual(requests.filter((url) => !url.startsWith(`${build.origin}/developer-lens/`) || /pulseboard/iu.test(url)), [], 'the page asked for something it must not')
    for (const url of requests.filter((url) => url.endsWith('.js'))) {
      assert.doesNotMatch(await (await fetch(url)).text(), /pulseboard|commit-atlas/iu, `${url} can reach usage collection`)
    }
    assert.equal(await page.evaluate(`typeof window.Pulseboard`), 'undefined')

    requests.length = 0
    await load('paste')
    assert.equal(await page.evaluate(`document.querySelector('.sky__play').textContent.trim()`), 'Pause', 'the story did not start by itself')
    // Use it: let it play to the end, choose every light, open the list.
    await page.poll(`document.querySelector('.sky__play').textContent.trim() !== 'Pause'`, 30_000)
    await page.evaluate(`document.querySelectorAll('.sky__light').forEach((light) => light.click())`)
    await page.evaluate(`document.querySelectorAll('details').forEach((details) => { details.open = true })`)
    await silent('using the story')
    assert.equal(await page.evaluate(`window.hacked`), undefined, 'the log ran a script')
    assert.equal(await page.evaluate(`document.querySelectorAll('img, iframe, #root script').length`), 0, 'a name became markup')
    assert.equal(await page.evaluate(`[...document.querySelectorAll('[href], [src]')].filter((node) => /canary|hacked|invalid/u.test(node.outerHTML)).length`), 0, 'a name reached an address')

    // The clip: names are announced, can be hidden, and nothing is saved before the visitor records.
    const press = (words) => page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('${words}')).click()`)
    const status = (words, wait) => page.poll(`document.querySelector('.share-status').textContent.includes('${words}')`, wait)
    assert.match(await page.evaluate(`document.querySelector('.your-log__names').textContent`), /shows these folder names:.*canary-folder/u)
    await press('Record the clip')
    await page.poll(`window.drawn.includes('The folders of one Git repository.') && document.querySelector('.share-clip').textContent.includes('Recording')`)
    const shown = await page.evaluate(`window.drawn`)
    assert.ok(shown.includes('canary-folder'), 'the clip did not draw the names it announced')
    assert.deepEqual(shown.filter((text) => DATE.test(text)), [], 'a date reached the clip')
    await page.evaluate(`document.querySelector('.your-log__names input').click()`)
    await status('Recording cancelled. Nothing was saved.')
    await silent('hiding the names during a recording')
    assert.deepEqual(saves, [], 'something was saved without a finished recording')
    await page.evaluate(`window.drawn.length = 0`)
    await press('Record the clip')
    await status('Nothing was uploaded.', 40_000)
    const drawn = await page.evaluate(`window.drawn`)
    assert.ok(drawn.includes('One Git repository. Folder names are hidden.') && drawn.some((text) => /^Folder \d+$/u.test(text)), 'the clip did not draw its replacement names')
    assert.deepEqual(drawn.filter((text) => DATE.test(text) || /canary|docs|proto|invalid|script|xxx/u.test(text)), [], 'a hidden name or a date reached the clip')
    for (const end = Date.now() + 20_000; finished === 0 && Date.now() < end;) await new Promise((done) => setTimeout(done, 50))
    assert.equal(finished, 1, 'the clip was not saved')
    await silent('saving a clip')
    assert.equal(saves.length, 1, 'one click must save one file')
    assert.ok(saves[0].url.startsWith(`blob:${build.origin}/`), 'the file was not made in this tab')
    assert.match(saves[0].suggestedFilename, /^my-git-log-replay\.(?:mp4|webm)$/u)
    const film = await readFile(join(saved, saves[0].suggestedFilename))
    assert.ok(film.length > 50_000, `the clip is only ${film.length} bytes`)
    assert.equal(film.includes('canary'), false, 'a folder name is inside the file')
    // Clear during a recording ends it, and no file follows.
    await press('Record the clip')
    await page.poll(`document.querySelector('.share-clip').textContent.includes('Recording')`)
    const overdue = Date.now() + CLIP_MS

    // Every way in, then Clear, then a reload with a log still open.
    for (const way of ['file', 'drop', 'paste']) {
      await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Clear my log')).click()`)
      await page.poll(`document.querySelector('textarea') !== null`)
      await silent(`Clear before ${way}`)
      await gone('Clear')
      await load(way)
      await silent(way)
    }
    await new Promise((done) => setTimeout(done, overdue - Date.now()))
    assert.equal(saves.length, 1, 'a recording outlived Clear and saved a file')
    await page.send('Page.reload', {})
    await page.poll(`document.readyState === 'complete' && document.querySelector('textarea') !== null`)
    await silent('a reload', own)
    await gone('A reload')

    // The browser itself refuses what the page's own code never tries.
    const refused = await page.evaluate(`(async () => {
      const refusals = window.refusals
      await fetch('/developer-lens/index.html').catch(() => {})
      navigator.sendBeacon('/developer-lens/index.html', 'x')
      new Image().src = 'https://example.invalid/x.png'
      try { document.createElement('div').innerHTML = '<b>x</b>' } catch { refusals.push('html') }
      await new Promise((done) => setTimeout(done, 300))
      return refusals
    })()`)
    assert.equal(refused.filter((directive) => directive === 'connect-src').length, 2, `connections were not refused: ${refused}`)
    assert.ok(refused.includes('img-src'), `an outside image was not refused: ${refused}`)
    assert.ok(refused.includes('html'), `text could become markup: ${refused}`)

  } finally {
    browser.listeners.delete(listen)
    try { await page.close() } finally { try { await browser.close() } finally { await build.close(); await rm(saved, { recursive: true, force: true }) } }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runOwnLogSmoke(process.argv[2] || 'dist').then(() => console.log('Own Git log: no request, nothing stored, names stay text, clip saved by a click only.'))
    .catch((error) => { console.error(`Own Git log check failed: ${error.message}`); process.exitCode = 1 })
}
