/** A published page with a real split player bundle, served inside Chromium. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { after, before } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile, renderFigure } from '@steamfield/relay'
import { encodeIndex } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene } from './sequence-play-fixtures.mjs'

const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + name + '.css')), 'utf8'))
  .join('\n')
let browser, flow
const files = new Map()
before(async () => {
  browser = await chromium.launch()
  flow = value(await compile('flowchart LR\n receipt[Receipt]'))
  const bundle = await build({
    stdin: {
      contents: `import { mount, loadPlayers } from '@steamfield/relay/player'
        import { mountExplorer } from '@steamfield/relay/explorer'
        window.relay = { mount, loadPlayers, mountExplorer }`,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, splitting: true, format: 'esm', outdir: 'out', chunkNames: '[name]-[hash]',
  })
  for (const file of bundle.outputFiles) files.set('/' + basename(file.path), file.text)
})
after(() => browser?.close())

export const figure = (input = scene, instanceId = 'qa') => value(renderFigure(input, { instanceId }))
export const flowchart = () => figure(flow)
export const button = (page, name) => page.getByRole('button', { name, exact: true })

export function connected(input = scene) {
  const root = structuredClone(input)
  root.title = 'Shop'
  root.nodes[1].inside = { type: 'flowchart', count: 1 }
  // Reserve a separate line for the interior count on both copies of the name.
  for (const layout of Object.values(root.layouts)) {
    const space = layout.sequence.names ? 14 : 20
    layout.boxes[1].titleY -= 4
    layout.boxes[1].h += space
    layout.sequence.lines[1].top += space
  }
  const views = [
    {
      figureId: 'shop-v0', type: 'sequence', path: root.path, title: 'Shop', groups: [],
      nodes: root.nodes.map(({ id, outside, inside }) => ({ id, outside, inside })),
      edges: root.edges.map(({ id, from, to }) => ({ id, from, to })),
    },
    {
      figureId: 'shop-v1', path: 'diagram.payments', title: 'Payments', groups: [], edges: [],
      nodes: [{ id: 'receipt', outside: false, inside: null }],
    },
  ]
  const index = value(encodeIndex({ version: 1, scope: 'shop', views }))
  return '<section data-relay-root="shop">' + figure(root, 'shop-v0') + figure(flow, 'shop-v1') +
    '<script type="application/json" data-relay-index>' + index + '</script></section>'
}

export async function open(t, {
  html = figure(), width = 1120, reducedMotion = 'no-preference', scripts = true,
  load = true, mount = true, requests = [], missing = false, clock = false,
} = {}) {
  const page = await browser.newPage({
    viewport: { width, height: width <= 480 ? 700 : 900 }, reducedMotion, javaScriptEnabled: scripts,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(4000)
  await page.route('https://relay.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:16px}' + css +
        '</style>' + html + '<script type="module" src="/stdin.js"></script>',
    })
    if (/^\/sequence-\w+\.js$/.test(path)) {
      requests.push('/sequence.js')
      if (missing) return route.abort()
    }
    if (!files.has(path)) return route.fulfill({ status: 404 })
    return route.fulfill({ contentType: 'text/javascript', body: files.get(path) })
  })
  await page.goto('https://relay.test/')
  if (!scripts) return page
  if (clock) {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  }
  await page.evaluate(async ({ load, mount }) => {
    const unwrap = (result) => {
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
      return result.value
    }
    window.figure = document.querySelector('figure')
    window.original = figure.outerHTML
    window.section = document.querySelector('section')
    if (load) unwrap(await relay.loadPlayers(document.body))
    if (!mount) return
    if (section) window.explorer = unwrap(relay.mountExplorer(section))
    window.player = section ? explorer.player() : unwrap(relay.mount(figure))
  }, { load, mount })
  return page
}
