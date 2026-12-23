import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openBrowser, pageSession, serveBuild } from './atlasPointerSmoke.mjs'

const day = (weeksAgo) => new Date(Date.now() - weeksAgo * 7 * 86_400_000).toISOString().slice(0, 10)
const commit = (weeksAgo, ...paths) => `day ${day(weeksAgo)}\n\n${paths.join('\n')}\n`

/** Invented, and written to misbehave: markup, script addresses, hidden characters, impossible dates. */
const HOSTILE_LOG = [
  commit(20, '<img src=/developer-lens/stolen onerror="window.hacked=1">/a', 'canary-folder/a'),
  commit(12, '<script>window.hacked=1</script>/a', 'javascript:window.hacked=1/a'),
  commit(8, '"><iframe src=https://example.invalid/canary-folder>/a', '__proto__/a', `${'x'.repeat(5_000)}/a`),
  commit(3, '\u202Egnp.exe/a', 'https://example.invalid/canary-folder', 'canary-folder/b'),
  'day 9999-12-31\n\nfuture/a\nday 2026-02-31\n\nnever/a\n',
  commit(0, 'canary-folder/c', 'docs/a'),
].join('')

/** Everything a page can keep, read inside the page. */
const KEPT = `(async () => ({
  local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie, name: window.name,
  history: JSON.stringify(history.state), databases: await indexedDB.databases(), caches: await caches.keys(),
  workers: (await navigator.serviceWorker.getRegistrations()).length, address: location.href,
}))()`

/** Hands the page a paste, as a visitor's keyboard would. */
const paste = (text) => `(() => {
  const data = new DataTransfer()
  data.setData('text/plain', ${JSON.stringify(text)})
  document.querySelector('textarea').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
})()`

export async function runOwnLogSmoke(directory = 'dist') {
  const build = await serveBuild(directory)
  const browser = await openBrowser().catch(async (error) => { await build.close(); throw error })
  const page = await pageSession(browser, build.origin, 375)
  const requests = []
  const listen = ({ method, params }) => {
    if (method === 'Network.requestWillBeSent') requests.push(params.request.url)
    if (method === 'Network.webSocketCreated') requests.push(params.url)
  }
  browser.listeners.add(listen)
  try {
    const address = `${build.origin}/developer-lens/your-log.html`
    await page.send('Page.navigate', { url: address })
    await page.poll(`document.readyState === 'complete' && document.querySelector('textarea') !== null`)
    const before = await page.evaluate(KEPT)
    // The usage script is never asked for, and no script that did load can name it.
    assert.deepEqual(requests.filter((url) => !url.startsWith(`${build.origin}/developer-lens/`) || /pulseboard/iu.test(url)), [], 'the page asked for something it must not')
    for (const url of requests.filter((url) => url.endsWith('.js'))) {
      assert.doesNotMatch(await (await fetch(url)).text(), /pulseboard|commit-atlas/iu, `${url} can reach usage collection`)
    }
    assert.equal(await page.evaluate(`typeof window.Pulseboard`), 'undefined')

    requests.length = 0
    // A request the policy stops never reaches the network, but the page must not even try.
    await page.evaluate(`window.refusals = []; addEventListener('securitypolicyviolation', ({ effectiveDirective }) => window.refusals.push(effectiveDirective))`)
    await page.evaluate(paste(HOSTILE_LOG))
    await page.poll(`document.querySelector('[data-testid="sky-stage"]') !== null`)
    assert.match(await page.evaluate(`document.querySelector('[data-testid="sky-stage"]').textContent`), /canary-folder/u)
    // Use it: play to the end, choose every light, open the list.
    await page.evaluate(`document.querySelector('.sky__play').click()`)
    await page.poll(`document.querySelector('.sky__play').textContent.trim() !== 'Pause'`, 30_000)
    await page.evaluate(`document.querySelectorAll('.sky__light').forEach((light) => light.click())`)
    await page.evaluate(`document.querySelectorAll('details').forEach((details) => { details.open = true })`)
    await page.evaluate(`new Promise((done) => setTimeout(done, 1_000))`)
    assert.deepEqual(requests, [], 'a request was made after the log was loaded')
    assert.deepEqual(await page.evaluate(`window.refusals`), [], 'the page tried something its policy refuses')
    assert.deepEqual(await page.evaluate(KEPT), before, 'something was stored, or the address changed')
    assert.deepEqual(before, { local: {}, session: {}, cookie: '', name: '', history: 'null', databases: [], caches: [], workers: 0, address })
    assert.equal(await page.evaluate(`window.hacked`), undefined, 'the log ran a script')
    assert.equal(await page.evaluate(`document.querySelectorAll('img, iframe, #root script').length`), 0, 'a name became markup')
    assert.equal(await page.evaluate(`[...document.querySelectorAll('[href], [src]')].filter((node) => /canary|hacked|invalid/u.test(node.outerHTML)).length`), 0, 'a name reached an address')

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

    await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Clear my log')).click()`)
    await page.poll(`document.querySelector('textarea') !== null`)
    assert.doesNotMatch(await page.evaluate(`document.documentElement.outerHTML`), /canary-folder/u, 'Clear left something behind')
    await page.evaluate(paste(HOSTILE_LOG))
    await page.poll(`document.querySelector('[data-testid="sky-stage"]') !== null`)
    await page.send('Page.reload', {})
    await page.poll(`document.readyState === 'complete' && document.querySelector('textarea') !== null`)
    assert.doesNotMatch(await page.evaluate(`document.documentElement.outerHTML`), /canary-folder/u, 'a reload kept the log')
  } finally {
    browser.listeners.delete(listen)
    try { await page.close() } finally { try { await browser.close() } finally { await build.close() } }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runOwnLogSmoke(process.argv[2] || 'dist').then(() => console.log('Own Git log: no request, nothing stored, names stay text.'))
    .catch((error) => { console.error(`Own Git log check failed: ${error.message}`); process.exitCode = 1 })
}
