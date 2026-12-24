import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import stringify from 'rehype-stringify'
import { remarkRelay } from '@steamfield/relay/publish'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { buildSite } from '../apps/site/build.mjs'
import { pack } from './packed.mjs'

const project = resolve(import.meta.dirname, '..')
const base = '/docs/v1/'
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.txt': 'text/plain' }
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'"
let directory, site, server, origin, browser

before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'relay-site-test-'))
  site = join(directory, 'site')
  await buildSite({ library: pack(directory), output: site })
  server = createServer((req, res) => {
    const file = req.url.startsWith(base) ? req.url.slice(base.length) || 'index.html' : ''
    if (!readdirSync(site, { recursive: true }).includes(file) || !types[extname(file)]) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': types[extname(file)] + '; charset=utf-8', 'Content-Security-Policy': policy })
    res.end(readFileSync(join(site, file)))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  origin = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
  if (directory) rmSync(directory, { recursive: true, force: true })
})

/** Opens a page and fails the test on a script error, a failed request or a request outside the base path. */
async function open(t, name, { change, ...options } = {}) {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(6500)
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  page.on('request', (request) => request.url().startsWith(origin + base) || problems.push(request.url()))
  page.on('response', (response) => response.ok() || problems.push(response.status() + ' ' + response.url()))
  if (change)
    await page.route('**/' + name, async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: change(await response.text()) })
    })
  t.after(async () => {
    await page.close()
    assert.deepEqual(problems, [])
  })
  await page.goto(origin + base + name)
  return page
}

test('the index leads to every example from a nested address', async (t) => {
  const page = await open(t, '')
  const links = page.getByRole('main').getByRole('link')
  assert.deepEqual(
    (await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).map((href) => href.replace(/^\.\//, '')).sort(),
    ['platform.html', 'relay-walkthrough.html', 'shop.html'],
  )
  await links.first().click()
  await page.locator('figure').first().waitFor()
})

test('a story steps forward on the published article', async (t) => {
  const page = await open(t, 'relay-walkthrough.html')
  const figure = page.locator('figure', { hasText: 'The mailer picks up the receipt' })
  await figure.getByRole('button', { name: 'Next step' }).click()
  await figure.getByRole('button', { name: /^(Continue|Replay)$/ }).waitFor()
  assert.equal(await page.locator('p[role=status]').textContent(), '')
})

test('the platform page starts its diagram without a reported failure', async (t) => {
  const page = await open(t, 'platform.html')
  await page.getByRole('button', { name: 'Views' }).waitFor()
  assert.equal(await page.locator('p[role=status]').textContent(), '')
})

test('a nested system opens on the published shop page', async (t) => {
  const page = await open(t, 'shop.html')
  await page.getByRole('button', { name: 'Views' }).click()
  await page.getByRole('navigation', { name: 'Diagram views' }).getByRole('button', { name: 'Payments', exact: true }).click()
  await page.getByRole('heading', { name: 'Payments', level: 3 }).waitFor()
  assert.equal(await page.locator('p[role=status]').textContent(), '')
})

test('a page with all five types is built from plain fences and plays its state story', async (t) => {
  const markdown = `# How an order is kept

\`\`\`mermaid
flowchart LR
  web --> writer
  mermaid writer["Order writer"] {
    stateDiagram-v2
    placed --> paid
    %%@relay 1
    %%@step pay "The card is charged"
    %%@send placed -> paid
  }

  %%@relay 1
  %%@view shop "Shop"
\`\`\`

\`\`\`mermaid
sequenceDiagram
  buyer->>till: Pay
\`\`\`

\`\`\`mermaid
erDiagram
  buyer ||--o{ parcel : receives
\`\`\`

\`\`\`mermaid
classDiagram
  Order --> Receipt
\`\`\`
`
  const article = await unified()
    .use(remarkParse)
    .use(remarkRelay, { instanceId: 'order', plain: true })
    .use(remarkRehype)
    .use(stringify)
    .process(markdown)
  // The article stands in for one of the site's own, so its script and its CSP are the site's.
  const page = await open(t, 'shop.html', {
    change: (html) => html.replace(/(<main[^>]*>)[\s\S]*<\/main>/, (_, main) => main + article + '</main>'),
  })
  const main = page.getByRole('main')
  for (const words of ['Pay', 'parcel', 'Receipt'])
    await main.locator('svg:visible').getByText(words, { exact: true }).first().waitFor()
  await page.getByRole('button', { name: 'Explore Order writer', exact: true }).click()
  await main.getByRole('button', { name: /^Play( from start)?$/ }).filter({ visible: true }).first().click()
  const replay = main.getByRole('button', { name: 'Replay', exact: true }).filter({ visible: true })
  await replay.waitFor({ timeout: 15000 })
  assert.equal(await page.locator('p[role=status]').textContent(), '')
})

test('without JavaScript every figure and its explanation keep their place in the text', async (t) => {
  const page = await open(t, 'relay-walkthrough.html', { javaScriptEnabled: false })
  const text = await page.getByRole('main').innerText()
  const order = [
    'The checkout page sends each order',
    'Checkout → Orders API',
    'A busy mail provider can delay',
    'The mailer picks up the receipt',
    'The provider accepts the retry and confirms delivery',
    'The mailer retries the receipt.',
    'Order history records the delivery',
    'receipt.delivered',
    'Mailer → Provider: Receipt',
    'The article ends here.',
  ].map((phrase) => [text.indexOf(phrase), phrase])
  assert.deepEqual(order.filter(([at]) => at < 0), [])
  assert.deepEqual(order.toSorted(([a], [b]) => a - b), order)
  assert.equal(await page.locator('figure').count(), 4)
  for (const figure of await page.locator('figure').all())
    assert.equal(await figure.locator('svg').filter({ visible: true }).count(), 1)
})

test('one damaged figure stays readable, is named, and does not stop its neighbor', async (t) => {
  const page = await open(t, 'relay-walkthrough.html', {
    change(html) {
      const first = html.search(/data-relay-scene(="")?>/)
      assert.ok(first > 0)
      return html.slice(0, first) + html.slice(first).replace('"version":1', '"version":99')
    },
  })
  const damaged = page.locator('figure', { hasText: 'The mailer picks up the receipt' })
  const neighbor = page.locator('figure', { hasText: 'Order history records the delivery' })
  await neighbor.getByRole('button', { name: 'Play from start' }).waitFor()
  const status = await page.locator('p[role=status]').textContent()
  assert.match(status, /Receipt queue/)
  assert.doesNotMatch(status, /Order history/)
  assert.equal(await damaged.getByRole('button', { name: 'Next step' }).count(), 0)
  assert.equal(await damaged.locator('svg').filter({ visible: true }).count(), 1)
  assert.ok(await damaged.getByText('The provider is busy and the mailer waits').first().isVisible())
})

test('the finished site holds only pages, one figure stylesheet, the script and the notices', () => {
  const names = readdirSync(site, { recursive: true }).sort()
  assert.ok(names.includes('THIRD-PARTY-NOTICES.txt'))
  assert.equal(readFileSync(join(site, 'THIRD-PARTY-NOTICES.txt'), 'utf8'), 'Notices from the packed library.\n')
  for (const name of names) {
    assert.match(name, /^(index|shop|platform|relay-walkthrough)\.html$|\.(css|js)$|^THIRD-PARTY-NOTICES\.txt$/)
    const text = readFileSync(join(site, name), 'utf8')
    assert.ok(!text.includes(project) && !text.includes(tmpdir()), name + ' contains a local path')
    if (!name.endsWith('.html')) continue
    assert.doesNotMatch(text, /(?:src|href)="\/(?!\/)/, name + ' uses a root-absolute address')
    // One copy of the packaged figure rules, whether linked or inline.
    const linked = [...text.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map((m) => readFileSync(join(site, m[1]), 'utf8'))
    const styles = linked.join('\n') + [...text.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
    if (name !== 'index.html') assert.equal(styles.split('.relay-transcript{').length + styles.split('.relay-transcript {').length, 3, name)
  }
})

test('the example site locks the same versions as the library, whose notices it ships', () => {
  const locked = (path) => JSON.parse(readFileSync(join(project, path), 'utf8')).packages
  const versions = (packages) => Object.entries(packages).map(([at, { version }]) => [at, version])
  const own = locked('package-lock.json')
  const shared = versions(locked('apps/site/package-lock.json')).filter(([at]) => at && at in own)
  assert.ok(shared.some(([at]) => at === 'node_modules/markdown-it'))
  assert.deepEqual(shared.filter(([at, version]) => version !== own[at].version), [])
})

for (const [name, library, message] of [
  ['an archive without the publishing entry', (at) => pack(at, (m) => { delete m.exports['./publish'] }), /publish/],
  ['an archive without the player entry', (at) => pack(at, (m) => { delete m.exports['./bootstrap'] }), /bootstrap/],
  ['an archive whose dependency differs from the site lockfile', (at) => pack(at, (m) => { m.dependencies['markdown-it'] = '14.0.0' }), /markdown-it \^14\.4\.0.*14\.0\.0/],
  ['a file that is not an archive', (at) => {
    const path = join(at, 'broken.tgz')
    writeFileSync(path, 'not an archive')
    return path
  }, /broken\.tgz/],
  ['a missing archive', (at) => join(at, 'missing.tgz'), /missing\.tgz/],
]) {
  test(`building from ${name} fails by name and leaves no pages`, async (t) => {
    const work = mkdtempSync(join(tmpdir(), 'relay-site-failed-'))
    t.after(() => rmSync(work, { recursive: true, force: true }))
    const output = join(work, 'site')
    await assert.rejects(buildSite({ library: library(work), output }), message)
    assert.deepEqual(existsSync(output) ? readdirSync(output) : [], [])
  })
}
