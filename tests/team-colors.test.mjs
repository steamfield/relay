/** One `colors` option, whichever way a diagram reaches a page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { unified } from 'unified'
import { compile, renderFigure, renderSvg } from 'relay-diagrams'
import { renderSheet } from 'relay-diagrams/author'
import { decodeIndex, decodeScene } from 'relay-diagrams/payload'
import { prepareDocument, remarkRelay } from 'relay-diagrams/publish'
import { renderMarkdown } from 'relay-diagrams/reader'
import { cases, document, value } from './fixtures.mjs'
import { dark, light, relays } from './palettes.mjs'

const colors = {
  light: { paper: '#fffaf2', ink: '#2b1b3d', line: '#5a4a6e', action: '#7a3cff', store: '#ffd6a5', later: '#b8e8c8', gateway: '#ffc2d1', waiting: '#ffe45c', done: '#1d6b3a', failed: '#a3123a' },
  dark: { paper: '#1b1524', ink: '#f6effc', line: '#b7a6cf', action: '#b79aff', store: '#7a4a1a', later: '#1f5a3a', gateway: '#7a2440', waiting: '#ffe45c', done: '#7fe0a0', failed: '#ff9ab0' },
}
const shop = document('Examples/shop')
const markdown = '# One\n\n```mermaid\n' + cases.checkout.trim() + '\n```\n\n' + shop
const own = (html) => [...html.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map(([, hex]) => hex).filter((hex) => relays.has(hex))
const scenes = (html) => [...html.matchAll(/data-relay-scene>([^<]+)/g)].map(([, text]) => value(decodeScene(text)))

const hosts = {
  'prepareDocument': async (options) => value(await prepareDocument(markdown, options)).roots.map(({ html }) => html).join(''),
  'the reader': async (options) => value(await renderMarkdown(markdown, options)).html,
  'the remark plugin': async (options) =>
    String(
      await unified()
        .use(remarkParse)
        .use(remarkRelay, options)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeStringify)
        .process(markdown),
    ),
}
for (const [name, publish] of Object.entries(hosts))
  test(name + ' draws in a team’s colors and leaves none of Relay’s', async () => {
    const plain = await publish({ instanceId: 'doc' })
    const html = await publish({ instanceId: 'doc', colors })
    assert.ok(own(plain).length > 20)
    assert.deepEqual(own(html), [])
    assert.match(html, /--relay-light-store: ?#ffd6a5/)
    assert.match(html, /--relay-dark-store: ?#7a4a1a/)
  })

test('connected diagrams carry the palette once, and a diagram on its own carries it in its scene', async () => {
  const { roots } = value(await prepareDocument(markdown, { instanceId: 'doc', colors }))
  const [alone, connected] = roots.map(({ html }) => html)
  assert.equal(scenes(alone)[0].palette.light.store, '#ffd6a5')
  const index = value(decodeIndex(connected.match(/data-relay-index>([^<]+)/)[1]))
  assert.equal(index.palette.dark.store, '#7a4a1a')
  assert.ok(scenes(connected).length > 0)
  for (const scene of scenes(connected)) assert.equal(scene.palette, undefined)
  assert.equal(connected.match(/--relay-light-store:/g).length, 1)
})

test('a document without colors publishes no palette', async () => {
  for (const { html } of value(await prepareDocument(markdown, { instanceId: 'doc' })).roots)
    assert.doesNotMatch(html, /palette|--relay-/)
})

test('a drawing, a figure and the author’s sheet take the same option', async () => {
  const scene = value(await compile(cases.checkout))
  for (const theme of ['light', 'dark']) {
    const svg = value(renderSvg(scene, { theme, colors }))
    assert.deepEqual(own(svg), [])
    assert.ok(svg.includes(colors[theme].paper))
  }
  assert.deepEqual(own(value(renderFigure(scene, { instanceId: 'x', colors }))), [])
  const { roots } = value(await prepareDocument(shop))
  const { html, pictures } = value(renderSheet(roots, { theme: 'dark', colors }))
  for (const page of [html, ...pictures.map((picture) => picture.html)]) {
    assert.deepEqual(own(page), [])
    assert.ok(!page.includes(dark.paper), 'the page around the drawing is still Relay’s')
  }
})

test('a sheet of documents already in a team’s colors puts them on that team’s page', async () => {
  const { roots } = value(await prepareDocument(shop, { colors }))
  const { html } = value(renderSheet(roots, { theme: 'dark' }))
  assert.ok(html.includes('background:' + colors.dark.paper))
  assert.ok(!html.includes(dark.paper))
})

test('a pair that is hard to read is reported once, and the build goes on', async () => {
  const weak = { light: { action: '#ffe680' }, dark: { action: '#ffe680' } }
  const { roots, diagnostics } = value(await prepareDocument(markdown, { colors: weak, strict: true }))
  assert.equal(roots.length, 2)
  assert.deepEqual(diagnostics.filter(({ code }) => code === 'W_CONTRAST').length, 1)
  const [{ severity, message, range }] = diagnostics
  assert.deepEqual([severity, range], ['warning', undefined])
  assert.match(message, /#ffe680/)
  const half = value(await prepareDocument(markdown, { colors: { light: { store: '#ffd6a5' } } }))
  assert.deepEqual(half.diagnostics.map(({ code }) => code), ['W_COLORS'])
})

test('a color Relay can’t use is refused by name, and by every host', async () => {
  const bad = { light: { store: 'url(#x)' } }
  const scene = value(await compile(cases.checkout))
  for (const refused of [
    await prepareDocument(markdown, { colors: bad }),
    await renderMarkdown(markdown, { colors: bad }),
    renderSvg(scene, { colors: bad }),
    renderFigure(scene, { instanceId: 'x', colors: bad }),
    renderSheet([], { colors: bad }),
  ]) {
    assert.deepEqual([refused.ok, refused.diagnostics?.[0].code], [false, 'E_INPUT'])
    assert.match(refused.diagnostics[0].message, /store/)
  }
  await assert.rejects(hosts['the remark plugin']({ colors: bad }), ({ ruleId, reason }) => ruleId === 'E_INPUT' && /store/.test(reason))
  for (const colors of [null, [], 'red', { light: null }, { sepia: {} }])
    assert.equal((await prepareDocument(markdown, { colors })).ok, false, JSON.stringify(colors))
})

test('`plain` decides whether an unmarked flowchart is drawn, and the old name says so', async () => {
  const unmarked = '```mermaid\nflowchart LR\na --> b\n```\n'
  assert.equal(value(await prepareDocument(unmarked)).roots.length, 0)
  assert.equal(value(await prepareDocument(unmarked, { plain: true })).roots.length, 1)
  const old = await prepareDocument(unmarked, { ['plain' + 'Flowcharts']: true })
  assert.equal(old.ok, false)
  assert.match(old.diagnostics[0].repair, /\bplain\b/)
  await assert.rejects(hosts['the remark plugin']({ ['plain' + 'Flowcharts']: true }), /\bplain\b/)
})

test('VS Code offers the ten roles for light and dark', () => {
  const { contributes } = JSON.parse(readFileSync('apps/vscode/package.json', 'utf8'))
  const setting = contributes.configuration.properties['relay.colors']
  for (const mode of ['light', 'dark'])
    assert.deepEqual(Object.keys(setting.properties[mode].properties).sort(), Object.keys(colors[mode]).sort())
  assert.ok(Object.keys(light).includes('store'))
})
