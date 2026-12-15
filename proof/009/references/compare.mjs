/** Compare real Astro pages and generated Relay SVGs in the same browser. */
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { stage } from '../test/stage.mjs'
import { reference, landing } from './sites.mjs'
import { measure, capture } from './measure.mjs'
import { events } from './events.mjs'

const output = new URL('../../../evidence/009/references/', import.meta.url)
const rows = []
const inputs = {}
const sizes = [1120, 360, 720, 320]
const env = await stage()
const options = { colorScheme: 'light', reducedMotion: 'reduce', deviceScaleFactor: 1, serviceWorkers: 'block' }

function verify(name, site, { labels, minimum, clipped }) {
  const text = labels
    .map((l) => l.text)
    .join('|')
    .replaceAll('-|', '-')
  assert.ok(labels.length)
  if (name === 'rr') {
    for (const label of [
      'Your laptop',
      'Agent 1',
      'Agent 2',
      'Agent 3',
      'Agent 4',
      'm4-mini',
      'm1-linux',
      'm1-mini',
    ])
      assert.ok(text.includes(label), 'Missing ' + label)
    if (!site) assert.equal((text.replaceAll('|', ' ').match(/Locked by Agent 1/g) ?? []).length, 3)
  } else {
    assert.match(text, /site-console\|running/i)
    assert.match(text, /site-commands\|waiting/i)
    assert.match(text, /site-e2e\|running/i)
  }
  if (!site) {
    assert.ok(minimum >= 12)
    assert.deepEqual(clipped, [])
  }
}

async function proof(page, name) {
  await page.goto(env.url + '/#' + name)
  const svg = page.locator('#drawing svg')
  await svg.waitFor()
  return svg
}

async function check(name, ref, width, site) {
  const viewport = { width, height: width <= 360 ? 640 : 860 }
  const page = await env.browser.newPage({ viewport, ...options })
  page.setDefaultTimeout(10000)
  const source = site ? 'original' : 'relay'
  const filename = (state) => new URL([name, source, width, state].join('-') + '.png', output).pathname
  try {
    const svg = site ? await landing(page, ref) : await proof(page, name)
    const poster = await measure(svg)
    verify(name, site, poster)
    assert.ok(poster.width <= width)
    const row = { name, source, viewport, poster }
    if (!site) {
      row.article = (await page.locator('#figures').boundingBox()).width
      row.summary = await page.locator('#snapshot').innerText()
      if (width === 360) await page.screenshot({ path: filename('first-screen') })
    }
    await capture(page, svg, filename('poster'))
    if (width === 1120 || width === 360) row.checkpoints = await events(page, svg, name, site, filename)
    if (name === 'rr' && !site && width === 360) {
      // Corrupt the displayed result on a disposable page, after all clean captures.
      await page.locator('#steps button').filter({ hasText: 'Busy' }).click()
      verify(name, site, await measure(svg))
      await svg.locator('[data-node=linux]').evaluate((el) => el.remove())
      const broken = await measure(svg)
      assert.throws(() => verify(name, site, broken), { name: 'AssertionError', message: /Missing m1-linux/ })
    }
    rows.push(row)
    console.log(name, source, width, poster.width, poster.height, poster.minimum)
  } finally {
    await page.close()
  }
}
try {
  mkdirSync(output, { recursive: true })
  for (const name of ['rr', 'foreman']) {
    const ref = reference(name)
    inputs[name] = ref.provenance
    for (const width of sizes) {
      await check(name, ref, width, true)
      await check(name, ref, width, false)
    }
  }
  const report = {
    browser: env.browser.version(),
    options,
    inputs,
    rows,
    negativeControl: 'Removing m1-linux from a disposable phone page failed the peer inventory.',
  }
  writeFileSync(new URL('results.json', output), JSON.stringify(report, null, 2) + '\n')
} finally {
  await env.close()
}
