/** What the web app, the installed library and the desktop extension ship for charts. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import test, { after, before, describe } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { buildExtension } from '../apps/vscode/build.mjs'
import { packLibrary } from '../scripts/candidate/library.mjs'
import { buildWeb } from '../scripts/web/build.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { documentedPolicy } from './candidate/serve.mjs'

const project = resolve(import.meta.dirname, '..')
const packages = ['@mermaid-js/mermaid-base', '@mermaid-js/diagram-pie']
// Only Mermaid's pie renderer writes this class. The language parser has no drawing code.
const pieRenderer = 'pieOuterCircle'

function directory(t) {
  const path = mkdtempSync(join(tmpdir(), 'relay-pictures-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  return path
}

function checkNotices(notices) {
  for (const name of packages) {
    const license = readFileSync(join(project, 'node_modules', name, 'LICENSE'), 'utf8').trimEnd()
    assert.ok(notices.includes(`\n${name} 13.0.0\n\n${license}`), name + ' license missing')
  }
}

test('the packed library includes the drawing module, its dependencies and their licenses', async (t) => {
  const output = directory(t)
  const archive = await packLibrary({ project, output })
  execFileSync('tar', ['-xzf', archive], { cwd: output })
  const read = (name) => readFileSync(join(output, 'package', name), 'utf8')
  const { dependencies } = JSON.parse(read('package.json'))
  const drawing = read('dist/picture/mermaid.js')
  for (const name of packages) {
    assert.equal(dependencies[name], '13.0.0')
    assert.ok(drawing.includes(name), name)
  }
  checkNotices(read('THIRD-PARTY-NOTICES.txt'))
})

test('the VSIX bundles the pie renderer only in its offline worker and includes its licenses', async (t) => {
  const folder = directory(t)
  const output = join(folder, 'relay.vsix')
  await buildExtension({ output })
  execFileSync('unzip', ['-q', output, '-d', folder])
  const read = (name) => readFileSync(join(folder, 'extension', name), 'utf8')
  assert.ok(read('worker.cjs').includes(pieRenderer))
  for (const name of ['host.cjs', 'media/panel.js']) assert.ok(!read(name).includes(pieRenderer), name)
  checkNotices(read('THIRD-PARTY-NOTICES.txt'))
})

describe('Read and Playground under /relay/', () => {
  let output, server, browser, url, drawings
  before(async () => {
    output = mkdtempSync(join(tmpdir(), 'relay-web-'))
    await buildWeb({ output })
    drawings = readdirSync(output).filter((file) =>
      file.endsWith('.js') && readFileSync(join(output, file), 'utf8').includes(pieRenderer))
    server = webServer(pathToFileURL(output + '/'))
    await new Promise((done) => server.listen(0, '127.0.0.1', done))
    url = 'http://127.0.0.1:' + server.address().port + '/relay/'
    browser = await chromium.launch()
  })
  after(async () => {
    await browser?.close()
    if (server) await new Promise((done) => server.close(done))
    if (output) rmSync(output, { recursive: true, force: true })
  })

  test('the app and worker serve their drawing chunks under the documented policy', async () => {
    assert.equal(drawings.length, 2)
    assert.ok(drawings.some((file) => file.startsWith('worker-')))
    for (const file of ['', 'worker.js', ...drawings]) {
      const response = await fetch(url + file)
      assert.equal(response.status, 200, file)
      assert.equal(response.headers.get('Content-Security-Policy'), documentedPolicy, file)
      if (file) assert.match(response.headers.get('Content-Type'), /^text\/javascript/)
      await response.arrayBuffer()
    }
  })

  test('an ordinary diagram loads nothing that draws charts', async (t) => {
    const page = await browser.newPage()
    t.after(() => page.close())
    const requests = []
    page.context().on('request', (request) => requests.push(new URL(request.url()).pathname))
    await page.goto(url)
    await page.locator('[data-pg=article] .relay-map svg:visible').first().waitFor()
    await page.evaluate(() => new Promise((done) => requestIdleCallback(done)))
    assert.ok(requests.includes('/relay/worker.js'))
    assert.deepEqual(requests.filter((path) => drawings.includes(basename(path))), [])
  })

  test('a chart is drawn on the next edit after its code didn’t load, and other diagrams never wait', async (t) => {
    const context = await browser.newContext()
    t.after(() => context.close())
    const chunk = drawings.find((file) => file.startsWith('worker-'))
    let isMissing = true
    let requests = 0
    await context.route('**/' + chunk, (route) => {
      requests++
      return isMissing ? route.fulfill({ status: 404 }) : route.continue()
    })
    const page = await context.newPage()
    await page.goto(url)
    await page.locator('[data-pg=status][data-state=ready]').waitFor()
    const source = page.getByRole('textbox', { name: 'Diagram source' })
    const document = (dogs) =>
      `\`\`\`mermaid\nflowchart LR\nShop --> Bank\n\`\`\`\n\n\`\`\`mermaid\npie\n"Dogs" : ${dogs}\n"Cats" : 3\n\`\`\`\n`
    await source.fill(document(5))
    const article = page.locator('[data-pg=article]')
    await article.getByText('The code that draws charts didn’t load.').first().waitFor()
    assert.equal(await article.locator('[data-layout=wide] [data-node=Shop]').count(), 1)
    assert.equal(requests, 1)

    isMissing = false
    await source.fill(document(6))
    await article.locator('[data-node=picture]').first().waitFor()
    assert.equal(requests, 2)
  })

  test('Playground recognizes and highlights a bare pie header', async (t) => {
    const page = await browser.newPage()
    t.after(() => page.close())
    await page.goto(url)
    await page.locator('[data-pg=status][data-state=ready]').waitFor()
    await page.getByRole('textbox', { name: 'Diagram source' }).fill('pie\n"Dogs" : 5')
    await page.locator('[data-pg=status][data-state=ready]').waitFor()
    assert.equal(await page.locator('[data-pg=kind]').innerText(), 'Graph')
    assert.deepEqual(await page.locator('[data-pg=colors] .pg-key').allTextContents(), ['pie'])
  })
})
