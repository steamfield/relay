/** Mistakes of single prints that a reader noticed, each held by the drawing it was found in. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { fence } from './look-fixtures.mjs'

const themes = ['press', 'blueprint', 'transit', 'blocks']
const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve(`@steamfield/relay/${name}.css`)), 'utf8')).join('\n')
let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

/** Prepares the first view of one diagram, with what its author is told. */
async function prepared(source, options) {
  const { roots, diagnostics } = value(await prepareDocument(fence(source), { plain: true, ...options }))
  const warned = diagnostics.some(({ message }) => message.startsWith('Relay replaced text color'))
  return { scene: roots[0].views[0].scene, warned }
}
const weightOf = (tag) => Number(/ stroke-width="([\d.]+)"/.exec(tag)[1])

test('no element of a sequence has an attribute twice, also in a branch the story skips', async () => {
  const source = `sequenceDiagram
    participant A as Shop
    participant B as Bank
    %%@relay 1
    %%@step go "Go"
    loop Daily
      alt Yes
        A->>B: Send
      else No
        autonumber
        B-->>A: Decline
        Note over A: Closed
      end
    end`
  for (const theme of themes) {
    const { scene } = await prepared(source, { theme })
    for (const mode of ['light', 'dark']) for (const layout of ['wide', 'compact']) {
      const svg = value(renderSvg(scene, { mode, layout, step: 'go' }))
      assert.ok(svg.includes('not this time'), theme)
      for (const [tag] of svg.matchAll(/<\w[^>]*>/g)) {
        const names = [...tag.matchAll(/ ([\w:-]+)="/g)].map(([, name]) => name)
        assert.equal(new Set(names).size, names.length, `${theme}, ${mode}, ${layout}: ${tag}`)
      }
    }
  }
})

test('the lifeline in the key is the one in the drawing, and no heavier than a message', async () => {
  const choices = themes.flatMap((from) => ['fine', 'regular', 'heavy'].flatMap((line) =>
    ['fine', 'track'].map((links) => ({ from, line, links }))))
  for (const theme of choices) {
    const { scene } = await prepared('sequenceDiagram\n  A->>+B: Ask\n  B-->>-A: Answer', { theme })
    const svg = value(renderSvg(scene))
    const [lifeline] = svg.match(/<path d="M[\d.]+ [\d.]+V[^>]*>/)
    const [sample] = svg.match(/<path d="M15 -3V23"[^>]*>/)
    const [message] = svg.match(/<g data-route="[^"]*"><path [^>]*>/)
    assert.equal(weightOf(sample), weightOf(lifeline), JSON.stringify(theme))
    assert.ok(weightOf(lifeline) <= weightOf(message), JSON.stringify(theme))
  }
})

test('in Blocks with fine lines a part that opens is clearly heavier than the same part at rest', async () => {
  const source = fence('flowchart LR\n  a[(Stock)] --> b[(Orders)]\n  %%@relay 1\n  %%@view top "Shop"\n' +
    '  %%@step go "Go"\n  %%@send a -> b "Order"') + '\n' +
    fence('flowchart LR\n  c --> d\n  %%@relay 1\n  %%@view top.a')
  for (const line of ['fine', 'regular', 'heavy']) {
    const { roots } = value(await prepareDocument(source, { theme: { from: 'blocks', line } }))
    const svg = value(renderSvg(roots[0].views[0].scene, { step: 'go' }))
    const [opens, rests] = ['a', 'b'].map((id) => weightOf(
      /<\w+ class="face"[^>]*>/.exec(svg.slice(svg.indexOf(`data-node="${id}"`)))[0]))
    assert.ok(opens >= rests + 0.2, `${line}: ${opens} next to ${rests}`)
  }
})

const chart = 'xychart-beta\n  x-axis [Jan, Feb, Mar]\n  y-axis "Orders" 0 --> 10\n  line [2, 7, 4]\n  line [6, 3, 9]'

test('in Blueprint the color of a series shows on both sides of its line, with links of any weight', async () => {
  for (const links of ['fine', 'regular', 'heavy', 'track']) {
    const { scene } = await prepared(chart, { theme: { from: 'blueprint', links } })
    const paths = value(renderSvg(scene)).match(/<path [^>]*stroke-width="[\d.]+"[^>]*>/g)
    const bands = paths.filter((path) => path.includes('translate(0 0)'))
    assert.ok(bands.length >= 2)
    for (const band of bands) {
      const d = / d="[^"]*"/.exec(band)[0]
      const [line] = paths.filter((path) => path.includes(d) && !path.includes(' transform='))
      assert.ok(weightOf(band) - weightOf(line) >= 3, `${links}: ${weightOf(line)} on ${weightOf(band)}`)
    }
  }
})

test('with forced colors a series is one thin line in every theme, not its band', async (t) => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.emulateMedia({ forcedColors: 'active' })
  for (const theme of themes) {
    const { scene } = await prepared(chart, { theme })
    await page.setContent(`<style>${css}</style>${value(renderFigure(scene, { instanceId: 'chart', theme }))}`)
    const series = await page.locator('svg[data-layout=wide] path[fill=none][data-stroke]').evaluateAll((paths) => {
      const byShape = Object.groupBy(paths, (path) => path.getAttribute('d'))
      // A series goes through three points here, and nothing else does.
      return Object.entries(byShape).filter(([d]) => /^M[^ML]+L[^ML]+L[^ML]+$/.test(d)).map(([, same]) => same).map((same) => same
        .map((path) => [getComputedStyle(path).stroke !== 'none', parseFloat(getComputedStyle(path).strokeWidth)]))
    })
    assert.equal(series.length, 2, theme)
    for (const same of series) {
      const widest = Math.max(...same.map(([, width]) => width))
      assert.deepEqual(same.filter(([shown]) => shown).map(([, width]) => width < widest), [true], theme)
    }
  }
})

/** Draws a part with a color for its words, and says which ink they have and whether the author hears of a change. */
async function written(theme, part, color, mode) {
  const { scene, warned } = await prepared(`flowchart LR\n  a${part} --> b\n  style a color:${color}`, { theme })
  const svg = value(renderSvg(scene, { mode }))
  const [, ink] = /<text [^>]*fill="(#\w+)"[^>]*>Stock</.exec(svg)
  return { ink, warned }
}

test('an author’s color for words is judged by what the theme draws behind them', async () => {
  // Dark blue is hard to read on Transit's blue for a store, and easy on the pale face it draws.
  assert.deepEqual(await written('transit', '[(Stock)]', '#0b3d91', 'light'), { ink: '#0b3d91', warned: true },
    'the dark page still needs another color')
  const dark = { dark: { store: '#ffd6a5' } }
  const { scene, warned } = await prepared('flowchart LR\n  a[(Stock)] --> b\n  style a color:#3a0d0d',
    { theme: 'transit', colors: dark })
  assert.ok(warned)
  assert.doesNotMatch(value(renderSvg(scene, { mode: 'dark' })), /<text [^>]*fill="#3a0d0d"[^>]*>Stock</)
})

test('words stay readable on a published scene that is drawn in another theme', async () => {
  const colors = { dark: { store: '#ffd6a5' } }
  const { scene } = await prepared('flowchart LR\n  a[(Stock)] --> b\n  style a color:#3a0d0d', { colors })
  // A published scene has the colors it was prepared with, and not what its author wrote.
  const { styles, ...published } = scene
  assert.ok(styles)
  const svg = value(renderSvg(published, { theme: 'transit', colors, mode: 'dark' }))
  assert.doesNotMatch(svg, /<text [^>]*fill="#3a0d0d"[^>]*>Stock</)
})

test('a color for words that a theme replaces is always reported', async () => {
  for (const theme of themes) for (const part of ['[(Stock)]', '[[Stock]]', '{{Stock}}', '{Stock}']) {
    for (const color of ['#0b3d91', '#3a0d0d', '#f2f2f2', '#777777']) {
      const inks = await Promise.all(['light', 'dark'].map((mode) => written(theme, part, color, mode)))
      const replaced = inks.some(({ ink }) => ink !== color)
      assert.equal(inks[0].warned, replaced, `${theme}, ${part}, ${color}: ${inks.map(({ ink }) => ink)}`)
    }
  }
})
