import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openBrowser, pageSession, serveBuild } from './atlasPointerSmoke.mjs'

/**
 * Plays the opening map in a real browser and measures every frame: no name may touch another
 * light, another name or a ring label, and none may leave the drawing. Serialized into the page.
 */
export async function watchReplay() {
  const stage = document.querySelector('[data-testid="sky-stage"]')
  const play = document.querySelector('.sky__play')
  const slider = document.querySelector('.sky__timeline input')
  const shows = (element) => getComputedStyle(element).visibility !== 'hidden' && Number(getComputedStyle(element).opacity) > 0
  const collisions = new Set()
  const weeks = new Set()
  const positions = new Set()
  let frames = 0
  let named = 0
  let lit = 0
  const look = () => {
    frames += 1
    const frame = stage.getBoundingClientRect()
    const week = slider.value
    weeks.add(week)
    const lights = [...stage.querySelectorAll('.sky__light')].filter(shows).map((light) => {
      const disc = light.querySelector('i').getBoundingClientRect()
      const label = light.querySelector('span')
      return { name: label.textContent, disc, box: shows(label) && label.textContent.trim() && label.offsetWidth ? label.getBoundingClientRect() : null }
    })
    positions.add(lights.map(({ disc }) => `${disc.x.toFixed(1)},${disc.y.toFixed(1)}`).join(' '))
    const rings = [...stage.querySelectorAll('[data-ring]')].filter(shows)
      .map((ring) => ({ name: ring.textContent, box: ring.getBoundingClientRect() }))
    lit += lights.length
    const boxes = [...lights.filter(({ box }) => box), ...rings]
    named += boxes.length - rings.length
    boxes.forEach(({ name, box }, index) => {
      if (box.left < frame.left - 1 || box.right > frame.right + 1 || box.top < frame.top - 1 || box.bottom > frame.bottom + 1) collisions.add(`week ${week}: ${name} leaves the drawing`)
      for (const light of lights) {
        if (light.name === name) continue
        const radius = light.disc.width / 2
        const x = light.disc.x + radius
        const y = light.disc.y + radius
        const gap = Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom))
        if (gap < radius) collisions.add(`week ${week}: ${name} touches the ${light.name} light`)
      }
      for (const other of boxes.slice(index + 1)) {
        if (box.left < other.box.right && other.box.left < box.right && box.top < other.box.bottom && other.box.top < box.bottom) {
          collisions.add(`week ${week}: ${name} touches ${other.name}`)
        }
      }
    })
  }
  const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  await nextFrame()
  // The map opens by playing from the first week, unless the reader asked for less motion.
  const opening = { playing: play.textContent.trim() === 'Pause', week: Number(slider.value) }
  // The controls share the first screen with the map: nothing may cover the button.
  const button = play.getBoundingClientRect()
  const covered = !play.contains(document.elementFromPoint(button.x + button.width / 2, button.bottom - 2))
  // Moving the timeline to its end stops it there.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, slider.max)
  slider.dispatchEvent(new Event('input', { bubbles: true }))
  // Names that have room again fade in over 0.2 seconds.
  await new Promise((done) => setTimeout(done, 400))
  await nextFrame()
  look()
  const atRest = { lights: lit, names: named }
  // The replay has to reach the last week by itself.
  weeks.clear()
  positions.clear()
  play.click()
  await nextFrame()
  // The button offers a replay again once the last week is reached.
  while (play.textContent.trim() === 'Pause') {
    look()
    await new Promise((done) => requestAnimationFrame(done))
  }
  look()
  const kept = named / lit
  // Choosing a light must not push its name over another one or off the edge.
  for (const light of [...stage.querySelectorAll('.sky__light')].filter(shows)) {
    light.click()
    await nextFrame()
    look()
  }
  // A name wider than the drawing, asked for with the keyboard, is cut short instead of running off.
  const light = [...stage.querySelectorAll('.sky__light')].find(shows)
  const label = light.querySelector('span')
  label.append('-with-a-very-long-name'.repeat(12))
  light.focus({ focusVisible: true })
  await nextFrame()
  await nextFrame()
  const cut = label.getBoundingClientRect()
  const edge = stage.getBoundingClientRect()
  if (!shows(label) || cut.left < edge.left - 1 || cut.right > edge.right + 1) collisions.add('a very long name leaves the drawing')
  return { opening, covered, frames, weeks: weeks.size, allWeeks: Number(slider.max) + 1, positions: positions.size, named: kept, atRest, collisions: [...collisions] }
}

export async function runSkySmoke(directory = 'dist') {
  const build = await serveBuild(directory)
  const browser = await openBrowser().catch(async (error) => { await build.close(); throw error })
  const results = []
  try {
    for (const { width, range, reduced, notice } of [
      { width: 375, range: '6 months' },
      { width: 375, range: '1 year' },
      { width: 1280, range: '6 months' },
      { width: 1280, range: '1 year' },
      { width: 375, range: '6 months', reduced: true },
      { width: 375, range: '6 months', notice: true },
    ]) {
      const page = await pageSession(browser, build.origin, width)
      try {
        if (reduced) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
        if (width === 375) await page.send('Emulation.setDeviceMetricsOverride', { width, height: notice ? 812 : 780, deviceScaleFactor: 1, mobile: true })
        await page.send('Page.navigate', { url: `${build.origin}/developer-lens/` })
        await page.poll(`document.readyState === 'complete' && document.fonts.status === 'loaded' && document.querySelector('[data-testid="sky-stage"]') !== null`)
        // The usage script stays silent here, so its notice is stood in for at the size measured on the live page.
        if (notice) await page.evaluate(`document.querySelector('[data-pulseboard-bar]').append(Object.assign(document.createElement('div'), { className: 'pb-bar', style: 'height: 118px' }))`)
        await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === ${JSON.stringify(range)}).click()`)
        await page.poll(`document.querySelector('.sky__timeline input').max ${range === '1 year' ? '>' : '<'} 40`)
        const seen = await page.evaluate(`(${watchReplay.toString()})()`, 90_000)
        const label = `${width}px, ${range}${reduced ? ', reduced motion' : ''}${notice ? ', first visit' : ''}`
        assert.equal(seen.opening.playing, !reduced, `${label}: the map ${reduced ? 'moves by itself' : 'does not start by itself'}`)
        assert.ok(reduced ? seen.opening.week === seen.allWeeks - 1 : seen.opening.week < 3, `${label}: the map opens on week ${seen.opening.week}`)
        assert.ok(!seen.covered, `${label}: the play button is not on the first screen`)
        assert.deepEqual(seen.collisions, [], `${label}: labels collide`)
        assert.equal(seen.weeks, seen.allWeeks, `${label}: the replay skipped a week`)
        // On a few publication dates one name has no room; src/lib/skyNames.test.ts holds the same limit.
        assert.ok(seen.atRest.names >= seen.atRest.lights - 1, `${label}: ${seen.atRest.lights - seen.atRest.names} lights have no name at rest`)
        assert.ok(seen.named > 0.85, `${label}: only ${Math.round(seen.named * 100)}% of the lights kept a name`)
        if (reduced) assert.ok(seen.positions <= seen.allWeeks, `${label}: lights slid between weeks`)
        else assert.ok(seen.positions > seen.allWeeks, `${label}: lights did not move between weeks`)
        results.push(`${label}: ${seen.frames} frames, ${Math.round(seen.named * 100)}% named`)
      } finally { await page.close() }
    }
    return results
  } finally { try { await browser.close() } finally { await build.close() } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runSkySmoke(process.argv[2] || 'dist').then((results) => console.log(`Opening map: no label touches a light or a label.\n${results.join('\n')}`))
    .catch((error) => { console.error(`Opening map check failed: ${error.message}`); process.exitCode = 1 })
}
