/** Run all 18 conditions against the served assets and record their provenance. */
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { listen, assets } from './server.mjs'
import { stories } from './stories.mjs'
import { hold, verify } from './checks.mjs'

const output = new URL('../../../evidence/008/study/', import.meta.url)
const record = process.argv.includes('--record')
const temporary = mkdtempSync(join(tmpdir(), 'relay-study-'))
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const docs = [
  '../../../Scenarios.md',
  '../protocol.md',
  '../blank-sheet.md',
  '../../../mocks/study/README.md',
  '../../003/author-task.md',
  '../../007/human-script.md',
  'stories.mjs',
  'server.mjs',
  'verify.mjs',
  'checks.mjs',
  'oracle.mjs',
  '../../003/scanner.mjs',
  '../../004/fixtures.mjs',
  '../package-lock.json',
]
const served = assets()
const hashes = {
  resources: Object.fromEntries([...served].map(([key, body]) => [key, digest(body)])),
  materials: Object.fromEntries(docs.map((file) => [file, digest(readFileSync(new URL(file, import.meta.url)))])),
}
if (!record)
  assert.deepEqual(
    hashes,
    JSON.parse(readFileSync(new URL('manifest.json', output))).hashes,
    'Study materials changed',
  )

async function runCase(browser, base, name, mode, viewport) {
  const id = [name, mode, viewport.width].join('-')
  const url = base + '/' + name + '/' + mode
  const page = await browser.newPage({ viewport, reducedMotion: 'no-preference', colorScheme: 'light' })
  page.setDefaultTimeout(6000)
  const requests = [],
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => requests.push(req.url()))
  try {
    await hold(page)
    await page.goto(url)
    const capture = join(temporary, id + '.png')
    const observations = await verify(page, stories.get(name), mode, viewport, capture)
    assert.deepEqual(errors, [])
    assert.equal(requests.includes(base + '/clock.mjs'), mode === 'playback')
    assert.ok(requests.every((u) => u.startsWith(base + '/')))
    return {
      id,
      url,
      viewport,
      column: viewport.width === 360 ? 328 : 680,
      requests,
      capture: 'captures/' + id + '.png',
      sha256: digest(readFileSync(capture)),
      ...observations,
    }
  } finally {
    await page.close()
  }
}

async function withServer(files, port, run) {
  const server = listen(files, port)
  await once(server, 'listening')
  try {
    return await run('http://127.0.0.1:' + server.address().port)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

async function negativeControl(browser) {
  const broken = new Map(served)
  const source = broken.get('/present.mjs').toString()
  broken.set(
    '/present.mjs',
    Buffer.from(
      source.replace('previous = key', "if(previous && mode==='manual') button('Play',()=>{}); previous = key"),
    ),
  )
  return withServer(broken, 0, async (base) => {
    await assert.rejects(runCase(browser, base, 'rr', 'manual', { width: 360, height: 640 }), {
      name: 'AssertionError',
      message: /Manual selection must not enable Play/,
    })
    return 'Injected Play on manual selection. The no-play assertion failed as required. Clean assets restored.'
  })
}

async function compare(browser, base) {
  for (const [path, body] of served) {
    const response = await fetch(base + path)
    assert.equal(response.status, 200)
    assert.equal(digest(await response.bytes()), digest(body))
  }
  for (const path of ['/rr/unknown', '/missing/still', '/rr/still?mode=playback', '/Scenarios.md']) {
    assert.equal((await fetch(base + path)).status, 404)
  }
  const results = []
  for (const name of stories.keys()) {
    let first
    for (const viewport of [
      { width: 900, height: 800 },
      { width: 360, height: 640 },
    ]) {
      for (const mode of ['still', 'manual', 'playback']) {
        const observed = await runCase(browser, base, name, mode, viewport)
        const comparable = { ...observed.poster, elapsed: '', ordered: observed.ordered }
        first ??= comparable
        assert.deepEqual(comparable, first)
        results.push(observed)
        console.log('passed', observed.id)
      }
    }
  }
  return results
}

const browser = await chromium.launch()
try {
  if (record) mkdirSync(new URL('captures/', output), { recursive: true })
  const negative = await negativeControl(browser)
  console.log(negative)
  const cases = await withServer(served, record ? 4320 : 0, (base) => compare(browser, base))
  if (record) {
    const results = JSON.stringify(cases, null, 2) + '\n'
    for (const { id, capture } of cases) copyFileSync(join(temporary, id + '.png'), new URL(capture, output))
    const manifest = {
      browser: browser.version(),
      negative,
      hashes,
      results: digest(results),
      passed: cases.map(({ id, url, viewport, column, capture, sha256 }) => ({
        id,
        url,
        viewport,
        column,
        capture,
        sha256,
      })),
    }
    writeFileSync(new URL('results.json', output), results)
    writeFileSync(new URL('manifest.json', output), JSON.stringify(manifest, null, 2) + '\n')
  } else {
    const manifest = JSON.parse(readFileSync(new URL('manifest.json', output)))
    assert.equal(digest(readFileSync(new URL('results.json', output))), manifest.results)
    for (const { capture, sha256 } of manifest.passed)
      assert.equal(digest(readFileSync(new URL(capture, output))), sha256)
  }
} finally {
  await browser.close()
  rmSync(temporary, { recursive: true, force: true })
}
