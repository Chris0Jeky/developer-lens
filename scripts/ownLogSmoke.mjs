import assert from 'node:assert/strict'
import { resolve } from 'node:path'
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
  // The browser asks for the page's icon when it likes, once or again. That exact address carries nothing.
  const icon = `${build.origin}/developer-lens/favicon.svg`
  const asked = () => [...new Set(requests)].filter((url) => url !== icon).sort()
  const listen = ({ method, params }) => {
    if (method === 'Network.requestWillBeSent') requests.push(params.request.url)
    if (method === 'Network.webSocketCreated') requests.push(params.url)
  }
  browser.listeners.add(listen)
  try {
    const address = `${build.origin}/developer-lens/your-log.html`
    // A request the policy stops never reaches the network, but the page must not even try.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.refusals = []; addEventListener('securitypolicyviolation', ({ effectiveDirective }) => window.refusals.push(effectiveDirective))` })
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

    // Every way in, then Clear, then a reload with a log still open.
    for (const way of ['file', 'drop', 'paste']) {
      await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Clear my log')).click()`)
      await page.poll(`document.querySelector('textarea') !== null`)
      await silent(`Clear before ${way}`)
      await gone('Clear')
      await load(way)
      await silent(way)
    }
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
    try { await page.close() } finally { try { await browser.close() } finally { await build.close() } }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runOwnLogSmoke(process.argv[2] || 'dist').then(() => console.log('Own Git log: no request, nothing stored, names stay text.'))
    .catch((error) => { console.error(`Own Git log check failed: ${error.message}`); process.exitCode = 1 })
}
