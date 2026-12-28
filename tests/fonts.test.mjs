/** A site can opt into either font without changing the room a drawing needs. */
import assert from 'node:assert/strict'
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after, before } from 'node:test'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { server as demo } from '../scripts/demo/server.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { bodies, document as markdown, value } from './fixtures.mjs'
import { drawn } from './look-fixtures.mjs'
import { launch } from './vscode-editor.mjs'

function checkPolicy(policy, source = "'self'") {
  const fonts = policy.split(';').map((rule) => rule.trim()).filter((rule) => rule.startsWith('font-src'))
  assert.deepEqual(fonts, ['font-src ' + source])
}

async function serve(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return 'http://127.0.0.1:' + server.address().port
}

test('the demo and Playground only allow fonts from their own origin', async (t) => {
  for (const server of [demo(), webServer()]) {
    const response = await fetch(await serve(t, server))
    assert.equal(response.status, 200)
    checkPolicy(response.headers.get('content-security-policy'))
    await response.arrayBuffer()
  }
})

test('the landing page and hosted Playground only allow fonts from their own origin', () => {
  const headers = readFileSync('apps/landing/public/_headers', 'utf8')
  const policies = [...headers.matchAll(/^ +Content-Security-Policy: (.+)$/gm)]
  assert.equal(policies.length, 2)
  for (const [, policy] of policies) checkPolicy(policy)
})

test('both VS Code previews limit fonts to webview resources', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: markdown('Examples/shop') })
  await editor.commands.get('relay.openSidePreview')()
  await editor.commands.get('relay.showAllViews')()
  const side = editor.panels['relay.preview']
  const views = editor.panels['relay.allViews']
  await views.until((html) => html.includes('<h1>'))
  for (const { webview } of [side, views]) {
    const [, policy] = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(webview.html)
    checkPolicy(policy, webview.cspSource)
  }
})

// The corpus of mocks/033/fonts.mjs, also in a checkout without Git metadata.
function diagramTexts() {
  const files = globSync([
    'docs/**/*.md', 'Examples/**/*.md', 'apps/landing/src/diagrams/**/*.md', 'README.md', 'Language.md',
  ])
  const labels = /"([^"\n]+)"|[[({|]([^\][(){}|"\n]+)[\])}|]|: ?([^\n]+)$|^ +(?:\w+ )?(\w+) *$/gm
  const words = new Set()
  for (const file of files) {
    for (const source of bodies(file.slice(0, -3))) {
      for (const [, quoted, part, tail, name] of source.matchAll(labels)) {
        const text = (quoted ?? part ?? tail ?? name).trim()
        if (/[\p{L}\d]/u.test(text)) words.add(text)
      }
    }
  }
  assert.ok(words.size >= 547, 'Found ' + words.size + ' texts')
  return [...words, 'JOB_ID_2024', 'WWWWWW', 'JJJJJJ', 'IIIIII']
}

const advances = JSON.parse(readFileSync('src/layout/advances.json', 'utf8'))
const words = diagramTexts()
let browser, scene
before(async () => {
  scene = value(await compile('flowchart LR\n  a[Orders] --> b[Store]'))
  browser = await chromium.launch()
})
after(() => browser?.close())

async function measure({ family, weight, words }) {
  const font = weight + ' 1000px "' + family + '"'
  await document.fonts.load(font)
  await document.fonts.ready
  const context = document.createElement('canvas').getContext('2d')
  context.font = font
  context.fontKerning = 'none'
  return words.map((word) => context.measureText(word).width)
}

function checkWidths(t, widths, weight, size) {
  // A service has 14 px on either side. Even a left-aligned line can use its trailing padding.
  const padding = 14
  const measured = words.map((word, i) => {
    const units = [...word].reduce((sum, c) => sum + (advances[weight][c.codePointAt(0)] ?? 1000), 0)
    return { word, width: widths[i] * size / 1000, room: units * size / 1000 }
  })
  const worst = measured.reduce((a, b) => a.width / a.room > b.width / b.room ? a : b)
  t.diagnostic(JSON.stringify({ weight, count: words.length, ...worst }))
  assert.deepEqual(measured.filter(({ width, room }) => width > room + padding), [])
}

async function diagramPage(t, font) {
  const dir = mkdtempSync(join(tmpdir(), 'relay-font-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  await build({
    entryPoints: { figure: '@steamfield/relay/figure.css', face: '@steamfield/relay/fonts/' + font + '.css' },
    bundle: true, outdir: dir, loader: { '.woff2': 'file' },
  })
  const html = '<!doctype html><link rel="stylesheet" href="./figure.css">' + drawn(scene, 'wide', { font })
  writeFileSync(join(dir, 'index.html'), html)
  return serve(t, webServer(pathToFileURL(dir + '/')))
}

for (const name of ['Bitter', 'Rubik']) {
  test(name + ' loads only on request and fits regular and bold diagram text', async (t) => {
    const font = name.toLowerCase()
    const family = 'Relay ' + name
    const origin = await diagramPage(t, font)
    const page = await browser.newPage()
    t.after(() => page.close())
    const fonts = []
    page.on('response', (response) => {
      if (response.request().resourceType() === 'font') fonts.push(response)
    })
    await page.goto(origin + '/relay/')
    const label = page.locator('svg text').first()
    const stack = await label.evaluate((el) => getComputedStyle(el).fontFamily)
    assert.equal(stack, '"' + family + '", system-ui, sans-serif')
    assert.deepEqual(fonts, [])
    await page.addStyleTag({ url: origin + '/relay/face.css' })
    const faces = await label.evaluate(async (el) => {
      el.getComputedTextLength()
      await document.fonts.ready
      return [...document.fonts].map(({ status, weight, display }) => [status, weight, display])
    })
    assert.deepEqual(faces, [['loaded', '400 700', 'swap']])
    assert.equal(fonts.length, 1)
    assert.equal(new URL(fonts[0].url()).origin, origin)
    assert.deepEqual(await fonts[0].body(), readFileSync('mocks/033/fonts/' + font + '.woff2'))
    for (const [weight, reserve, size] of [[400, 400, 13], [650, 600, 15]]) {
      const widths = await page.evaluate(measure, { family, weight, words })
      checkWidths(t, widths, reserve, size)
    }
  })
}
