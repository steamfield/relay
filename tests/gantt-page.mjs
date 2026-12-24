/**
 * A published page with a plan and the system it changes, served inside Chromium with a real split bundle.
 * Import it from a test file. It starts and closes its own browser.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { after, before } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + name + '.css')), 'utf8'))
  .join('\n')
const address = 'https://relay.test/'
const files = new Map()
let browser
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    stdin: {
      contents: `import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'
        import { mountExplorer } from '@steamfield/relay/explorer'
        import { mount } from '@steamfield/relay/player'
        window.relay = { loadPlayers, mountArticle, mount, mountExplorer }`,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, splitting: true, format: 'esm', outdir: 'out', chunkNames: '[name]-[hash]',
  })
  for (const file of bundle.outputFiles) files.set('/' + basename(file.path), file.text)
})
after(() => browser?.close())

/**
 * Publishes a document and puts 400 px of room around every diagram, so a jump between two of them has to scroll.
 * The roots are in one `main`, and `mountArticle` gets that.
 */
export async function article(markdown, { instanceId = 'doc', theme } = {}) {
  const { roots } = value(await prepareDocument(markdown, { strict: true, instanceId, theme }))
  return '<main>' + roots.map(({ html }) => `<p class="room">Some text</p>${html}`).join('') + '<p class="room">The end</p></main>'
}

/**
 * Opens a page and mounts each `main` on it. The test fails on any script error.
 *
 * @param html - From `article`. Join two for a page with two hosts, and give them two instance IDs.
 * @param options.column - The width of the column the diagrams are in. The window is 32 px wider.
 * @param options.now - The reader's time, as an ISO date and time with its offset. Only the date is fixed. Timers run.
 * @param options.timeZone - Where the reader is, such as 'Asia/Tokyo'.
 * @param options.touch - Lets the test tap.
 * @param options.scripts - Turn it off for a page without scripts.
 * @param options.missing - Blocks the file that a page loads for a plan.
 * @param options.mount - Turn it off to change the page first. Then call `mount`.
 */
export async function open(t, html, {
  column = 1088, height = 800, now = '2027-01-19T12:00:00Z', timeZone = 'UTC', reducedMotion = 'reduce',
  colorScheme = 'light', touch = false, scripts = true, missing = false, mount: mounts = true,
} = {}) {
  const page = await browser.newPage({
    viewport: { width: column + 32, height }, timezoneId: timeZone, hasTouch: touch, javaScriptEnabled: scripts,
    reducedMotion, colorScheme,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(5000)
  await page.clock.setFixedTime(new Date(now))
  await page.route(address + '**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:16px}.room{margin:0;height:400px}.room:last-child{height:100vh}' + css +
        '</style>' + html + '<script type="module" src="/stdin.js"></script>',
    })
    if (missing && /^\/gantt-\w+\.js$/.test(path)) return route.abort()
    if (!files.has(path)) return route.fulfill({ status: 404 })
    return route.fulfill({ contentType: 'text/javascript', body: files.get(path) })
  })
  await page.goto(address)
  if (scripts && mounts) await mount(page)
  return page
}

/**
 * Loads the players and mounts each `main`. Call it again after a reload. `articles` on the window has what
 * `mountArticle` returned for each. It returns what `loadPlayers` had to say about files that didn't load.
 */
export const mount = (page) => page.evaluate(async () => {
  const hosts = [...document.querySelectorAll('main')]
  const loaded = await relay.loadPlayers(document.body)
  window.articles = hosts.map((host) => {
    const mounted = relay.mountArticle(host)
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    return mounted.value
  })
  return loaded.ok ? [] : loaded.diagnostics.map(({ message }) => message)
})

/** The connected diagrams that hold a view with this title. */
export const system = (page, title) =>
  page.locator('[data-relay-root]').filter({ has: page.locator('figcaption > strong', { hasText: title }) })

/** The drawing of a task that this width shows, with its strip and its bar. */
export const task = (page, id) => page.locator(`[data-layout]:visible [data-node="${id}"]`)

/** Clicks a task the way a reader does, on its name unless told where. */
export const follow = (page, id, at) =>
  at ? task(page, id).locator('.face').click({ position: at }) : task(page, id).locator('text').first().click()

/** Waits until smooth scrolling and zooming are over, so a position can be read. */
export const settled = (page) => page.evaluate(async () => {
  const frame = () => new Promise(requestAnimationFrame)
  for (let still = 0, last; still < 5; await frame()) {
    const moving = document.getAnimations().some((animation) => animation.playState === 'running')
    still = !moving && scrollY === last ? still + 1 : 0
    last = scrollY
  }
})

/** How far something is from the top of the window, in whole pixels. */
export const topOf = (locator) => locator.evaluate((element) => Math.round(element.getBoundingClientRect().top) || 0)

/** Whether all of something is inside the window. */
export const inSight = (locator) => locator.evaluate((element) => {
  const box = element.getBoundingClientRect()
  return box.width > 0 && box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth
})

/**
 * Where the reader is. `focus` is what a screen reader calls the element with the focus, `task` the task it stands
 * for, and `ring` tells whether it's outlined. `views` is the open view of each mounted root, in the page's order.
 */
export const reader = (page) => page.evaluate(() => {
  const active = document.activeElement
  const style = getComputedStyle(active)
  return {
    focus: active === document.body ? '' : active.getAttribute('aria-label') ?? active.textContent.trim(),
    task: active.getAttribute('data-task') ?? undefined,
    ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
    scroll: Math.round(scrollY),
    views: [...document.querySelectorAll('[data-relay-active]')].map((root) => root.dataset.relayPath),
    entries: history.length,
    state: history.state,
    hash: location.hash,
  }
})

/** Moves the reader's clock and comes back to the tab, as after a night with the page open. */
export async function returnOn(page, now) {
  await page.clock.setFixedTime(new Date(now))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}
