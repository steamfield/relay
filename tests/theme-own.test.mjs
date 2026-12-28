/** A team can change any of the five themes without changing what a diagram says. */
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import stringify from 'rehype-stringify'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { renderFigure, renderSvg } from '@steamfield/relay'
import { drawView, renderSheet } from '@steamfield/relay/author'
import { prepareDocument, remarkRelay } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { value } from './fixtures.mjs'
import { fence, near, sameRoutes } from './look-fixtures.mjs'
import { checkTheme, drawingsOf, linesOnAuthorsGround } from './theme-checks.mjs'

const contrast = 'every word and line can be read against what is behind it'
checkTheme({ from: 'switchboard', font: 'rubik' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, dark, .*: only 25% of a line can be seen \(border\)$/,
    /, colors\.md, dark, .*, (payments|stock): only 5\d% of a line can be seen \(stroke\)$/,
    /, pie, dark, .*, picture: only \d+% of a line can be seen \(stroke\)$/,
  ],
})
for (const theme of [
  { from: 'press', corners: 'small', line: 'regular', links: 'track', font: 'rubik' },
  { from: 'blueprint', corners: 'soft', line: 'heavy', links: 'regular', font: 'bitter' },
  { from: 'press', corners: 'soft', line: 'fine', links: 'fine', font: 'system' },
]) checkTheme(theme, { [contrast]: [linesOnAuthorsGround] })

// Known strokes that fall below the visibility check. A new one or a fix to one of these fails the test.
checkTheme({ from: 'transit', corners: 'square', line: 'regular', links: 'fine', font: 'bitter' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, blocks, dark, (wide|compact), files>jobs: only 75% of a line can be seen \(stroke\)$/,
  ],
})
checkTheme({ from: 'blocks', corners: 'soft', line: 'fine', links: 'track', font: 'system' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, parts shop, dark, wide, ask>ring: only 80% of a line can be seen \(stroke\)$/,
  ],
})
checkTheme({ from: 'blocks', line: 'heavy' }, { [contrast]: [linesOnAuthorsGround] })

function* combinations(from) {
  for (const corners of ['square', 'small', 'soft'])
    for (const line of ['fine', 'regular', 'heavy'])
      for (const links of ['fine', 'regular', 'heavy', 'track'])
        for (const font of ['system', 'bitter', 'rubik']) yield { from, corners, line, links, font }
}

/** Paper, parts and words. A print can add shapes of its own inside a part. */
function places(svg) {
  const words = [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)]
  return {
    page: svg.match(/viewBox="[^"]*"/)[0],
    parts: [...svg.matchAll(/<g data-(node|group)="([^"]*)"[^>]*>/g)].map(([tag, , id]) =>
      [id, tag.match(/transform="[^"]*"/)?.[0]]),
    words: words.map(([, at, text]) => [at.match(/\b[xy]="[^"]*"/g), text.replace(/<[^>]*>/g, '')]),
  }
}

// Exercise every diagram type in both modes and layouts, including each step of the stories.
const examples = ['parts', 'story', 'sequence', 'order', 'er', 'class', 'gantt',
  'pie', 'gitGraph', 'mindmap.md', 'timeline.md', 'xychart.md']

for (const from of ['switchboard', 'press', 'blueprint', 'transit', 'blocks'])
  test(from + ' keeps every combination in place, small and free of private IDs', async () => {
    for (const { scene, layout, mode, step, own, document } of await drawingsOf('switchboard', examples)) {
      const expected = places(own)
      const limit = 2 * gzipSync(own).length
      for (const theme of combinations(from)) {
        const svg = value(renderSvg(scene, { layout, mode, step, theme }))
        const where = JSON.stringify({ theme, diagram: document.name, layout, mode, step })
        assert.deepEqual(places(svg), expected, where)
        sameRoutes(svg, own)
        assert.deepEqual(svg.match(/ id="[^"]+"/g), [' id="relay-title"', ' id="relay-desc"'], where)
        assert.doesNotMatch(svg, /url\(|<pattern|<clipPath|NaN|undefined|Infinity/, where)
        assert.ok(gzipSync(svg).length <= limit, where)
      }
    }
  })

const markdown = fence('flowchart LR\ncart[Cart] --> db[(Orders)]\n%%@relay 1')
let roots, scene
before(async () => {
  roots = value(await prepareDocument(markdown)).roots
  scene = roots[0].views[0].scene
})
const copy = { from: 'press', corners: 'small', colors: { light: { store: '#ffd6a5' } } }

for (const [name, draw] of [
  ['renderSvg', options => value(renderSvg(scene, options))],
  ['renderFigure', options => value(renderFigure(scene, { instanceId: 'shop', ...options }))],
  ['drawView', options => value(drawView(roots, options)).html],
  ['renderSheet', options => value(renderSheet(roots, options)).pictures[0].html],
  ['prepareDocument', async options => value(await prepareDocument(markdown, options)).roots[0].html],
  ['renderMarkdown', async options => value(await renderMarkdown(markdown, options)).html],
  ['remarkRelay', async options => String(await unified().use(remarkParse).use(remarkRelay, options)
    .use(remarkRehype).use(stringify).process(markdown))],
]) {
  test(name + ' draws Press with the team’s corners and store color', async () => {
    const html = await draw({ theme: copy })
    assert.match(html, /Relay Bitter/)
    assert.match(html, /#ffd6a5/)
    const face = html.match(/<rect class="face"[^>]*>/)[0]
    near(face.match(/ rx="([^"]+)"/)[1], 4)
    near(face.match(/ stroke-width="([^"]+)"/)[1], 2.5)
  })

  test(name + ' gives an unchanged theme the same bytes as its preset', async () => {
    const press = await draw({ theme: 'press' })
    assert.equal(await draw({ theme: { from: 'press' } }), press)
    assert.equal(await draw({ theme: {
      from: 'press', corners: 'square', line: 'heavy', links: 'heavy', font: 'bitter',
      colors: { light: { store: '#58c3d8' } },
    } }), press)
    const plain = await draw({})
    assert.equal(await draw({ theme: { from: 'switchboard' } }), plain)
    assert.equal(await draw({ theme: {
      from: 'switchboard', corners: 'small', line: 'regular', links: 'regular', font: 'system',
    } }), plain)
  })
}

test('site colors win over the team’s, then the preset supplies the remaining roles and swatches', async () => {
  const shade = { light: '#ffeebb', dark: '#503210' }
  const other = { light: '#ddffcc', dark: '#153921' }
  const theme = { from: 'press', colors: {
    light: { store: '#aaaabb', later: '#bbbbcc' }, dark: { store: '#212121', line: '#eeddcc' },
    swatches: { paid: shade, hold: other },
  } }
  const colors = { light: { store: '#ffd6a5' }, dark: { line: '#dddddd' }, swatches: { hold: shade, new: other } }
  const source = fence('flowchart LR\na:::paid --> b:::hold --> c:::new --> d:::green\n%%@relay 1')
  const article = value(await prepareDocument(source, { theme, colors }))
  assert.deepEqual(article.diagnostics, [])
  const { palette: { light, dark }, nodes } = article.roots[0].views[0].scene
  assert.deepEqual([light.store, light.later, light.line], ['#ffd6a5', '#bbbbcc', '#3d3d3d'])
  assert.deepEqual([dark.store, dark.later, dark.line], ['#212121', '#9c3a66', '#dddddd'])
  assert.deepEqual(nodes.map(node => node.paint.fill), [shade, shade, other, { light: '#c9e08f', dark: '#c9e08f' }])
})

test('translucent roles and swatches use the site’s paper in each mode', async () => {
  const colors = { light: { paper: '#eeeeee' }, dark: { paper: '#111111' } }
  const theme = { from: 'switchboard', colors: {
    light: { store: '#00000080' }, dark: { store: '#ffffff80' },
    swatches: { sent: { light: '#00000080', dark: '#ffffff80' } },
  } }
  const source = fence('flowchart LR\na:::sent --> b\n%%@relay 1')
  const { html, views } = value(await prepareDocument(source, { theme, colors })).roots[0]
  assert.match(html, /data-print="offset"/)
  const { palette, nodes } = views[0].scene
  assert.deepEqual([palette.light.store, palette.dark.store], ['#777777', '#888888'])
  assert.deepEqual(nodes[0].paint.fill, { light: '#777777', dark: '#888888' })
})

test('only the final colors warn and each warning names the layer that set the color', () => {
  const theme = { from: 'press', colors: {
    light: { line: '#eeeeee', ink: '#eeeeee' }, dark: { waiting: '#bf801a' },
  } }
  const colors = { light: { line: '#444444', action: '#eeeeee' } }
  const notes = options => value(renderSheet(roots, options)).warnings.map(({ code, location }) => [code, location])
  assert.deepEqual(notes({ theme, colors }), [
    ['W_CONTRAST', 'theme.colors.light.ink'], ['W_CONTRAST', 'colors.light.action'],
    ['W_COLORS', 'theme.colors.dark.waiting'], ['W_COLORS', 'colors.dark'],
  ])
  assert.deepEqual(notes({ theme: copy }), [['W_COLORS', 'theme.colors.dark']])
  // Setting the color Press already has in light is what the repair asks for.
  const both = { from: 'press', colors: { light: { store: '#58c3d8' }, dark: { store: '#212121' } } }
  assert.deepEqual(notes({ theme: both }), [])
})

test('a changed Switchboard publishes its print and keeps the chosen line weight', async () => {
  const theme = { from: 'switchboard', line: 'heavy' }
  const { html } = value(await prepareDocument(markdown, { theme })).roots[0]
  assert.match(html, /data-print="offset"/)
  near(html.match(/<rect class="face"[^>]*stroke-width="([^"]+)"/)[1], 2.5)
})

test('repeating a preset’s own colors draws the preset', async () => {
  const colors = { light: { paper: '#ffffff' }, dark: { paper: '#141b19' } }
  const [{ scene }] = value(await prepareDocument(fence('flowchart LR\n  a[(Stock)] --> b[Shop]'), { plain: true })).roots[0].views
  for (const mode of ['light', 'dark'])
    assert.equal(value(renderSvg(scene, { mode, theme: { from: 'switchboard', colors } })), value(renderSvg(scene, { mode })))
})

test('a field set to undefined is one that is left out', () => {
  const theme = { from: 'press', corners: undefined, line: undefined, links: undefined, font: undefined }
  assert.equal(value(renderSvg(scene, { theme })), value(renderSvg(scene, { theme: 'press' })))
})

test('bad theme fields name what to change without reading accessors', () => {
  let reads = 0
  const getter = { get() { reads++ } }
  const names = /switchboard.*press.*blueprint.*transit.*blocks/
  for (const [theme, location, repair] of [
    [{}, 'theme.from', names],
    [{ from: 'neon' }, 'theme.from', names],
    [{ ...copy, other: true }, 'theme.other', /from.*corners.*line/],
    [{ ...copy, corners: 'round' }, 'theme.corners', /square.*small.*soft/],
    [{ ...copy, line: 'thick' }, 'theme.line', /fine.*regular.*heavy/],
    [{ ...copy, links: 'track ' }, 'theme.links', /fine.*regular.*heavy.*track/],
    [{ ...copy, font: 'Inter' }, 'theme.font', /measures text.*font of your own.*system.*bitter.*rubik/],
    [{ ...copy, print: 'side' }, 'theme.print', /theme.from/],
    [{ ...copy, paper: 'grid' }, 'theme.paper', /theme.from/],
    [Object.defineProperty({ ...copy }, 'line', getter), 'theme.line', /line/],
    [[], 'theme', names],
    [new class { from = 'press' }(), 'theme', names],
    [{ ...copy, ['__proto__']: {} }, 'theme.__proto__', /from/],
    [{ ...copy, colors: { light: { ink: 'var(--ink)' } } }, 'theme.colors.light.ink', /hex/],
    [{ ...copy, colors: { light: Object.defineProperty({}, 'ink', getter) } }, 'theme.colors.light.ink', /ink/],
    [{ ...copy, colors: { swatches: { paid: { light: 'red' } } } }, 'theme.colors.swatches.paid.dark', /dark/],
  ]) {
    const refused = renderSvg(scene, { theme })
    assert.equal(refused.ok, false, location)
    assert.deepEqual(refused.diagnostics.map(d => [d.code, d.location]), [['E_INPUT', location]])
    assert.match(refused.diagnostics[0].repair, repair)
  }
  assert.equal(reads, 0)
})

test('the reader replaces a drawing for each changed field and keeps it for the same values', async t => {
  const bundle = await build({
    entryPoints: ['@steamfield/relay/reader'], bundle: true, write: false, globalName: 'relay',
  })
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const replaced = await page.evaluate(async source => {
    const reader = relay.mountReader(document.body).value
    let figure
    const changed = async theme => {
      const article = await reader.update(source, { theme })
      if (!article.ok) throw Error(JSON.stringify(article.diagnostics))
      const before = figure
      figure = document.querySelector('figure')
      return before !== figure
    }
    const theme = { from: 'press' }
    await changed(theme)
    const updates = []
    for (const field of [
      { corners: 'soft' }, { line: 'fine' }, { links: 'track' }, { font: 'rubik' },
      { colors: { light: { store: '#ffd6a5' } } }, { from: 'blocks' },
    ]) {
      Object.assign(theme, field)
      updates.push([await changed(theme), await changed(structuredClone(theme))])
    }
    reader.destroy()
    return updates
  }, markdown)
  assert.deepEqual(replaced, Array(6).fill([true, false]))
})
