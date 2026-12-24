/** The sizes, words and permitted markup of a picture before it has a palette. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { after, test } from 'node:test'
import { Worker } from 'node:worker_threads'
import { pictureScene } from '../dist/payload/picture-scene.js'
import { parseMarked } from '../dist/picture/svg.js'
import { value } from './fixtures.mjs'
import { paintedPieScene, pieDrawings, pieScene, pieTrees, pieView, shiftedDrawing } from './pictures-fixtures.mjs'

// The scaffold has no payload reader yet. Only while it is a stub, let prepare return the layout it made.
try {
  pictureScene.rule(pieScene, '$')
} catch (error) {
  if (error.message !== 'not implemented') throw error
  const original = pictureScene.rule
  after(() => { pictureScene.rule = original })
  pictureScene.rule = (view) => structuredClone(view)
}

const { layout } = await import('relay-diagrams/layout')
const { prepare } = await import('relay-diagrams')
const withPicture = (changes) => ({ ...pieView, picture: { ...pieView.picture, ...changes } })
const draw = async (view, width) => value(await layout(view, width))

/** A wider drawing scrolls at natural size. Nothing scales the letters below 12 px. */
function readable({ picture, width, height, boxes, routes, groups, solves }, column) {
  const { svg } = picture
  const { viewBox } = parseMarked(svg, 0)
  const sizes = [...svg.matchAll(/ font-size="([^"]+)"/g)].map(([, size]) => Number(size))
  assert.ok(sizes.length)
  const scale = width / viewBox.width
  assert.ok(scale <= 1 && Math.min(...sizes) * scale >= 12, `${Math.min(...sizes) * scale} px`)
  if (width > column) assert.equal(scale, 1)
  assert.ok(Math.abs(height - viewBox.height * scale) < 1)
  assert.deepEqual([picture.width, picture.height], [width, height])
  assert.deepEqual(boxes.map(({ id, w, h, lines }) => [id, w, h, lines]), [['picture', width, height, ['Pie chart']]])
  assert.deepEqual([routes, groups, solves], [[], [], 0])
}

for (const width of [720, 1088, 328])
  test(`the mock pie stays readable in a ${width} px column`, async () => {
    const drawn = await draw(pieView, width)
    readable(drawn, width)
    if (width >= 720) {
      assert.ok(drawn.width <= 663 && drawn.height <= 450)
      assert.match(drawn.picture.svg, />Late parcel \[42\]</)
    }
  })

test('a narrow article keeps the legend above the pie and a phone moves it below', async () => {
  const view = withPicture({ options: { legendPosition: 'top' } })
  const article = await draw(view, 328)
  const { wide, compact } = value(await prepare(view)).layouts
  for (const [drawing, column] of [[article, 328], [wide, 1088], [compact, 328]]) readable(drawing, column)
  for (const drawing of [article, wide, compact]) {
    const { children, viewBox } = parseMarked(drawing.picture.svg, 0)
    const swatch = children.flatMap((group) => group.children).find((item) => item.name === 'rect')
    assert.equal(Number(swatch.attributes.y) > viewBox.height / 2, drawing === compact)
  }
  assert.equal(compact.width, 328)
})

function named(label, name = label) {
  return withPicture({
    source: `pie\n"${label}": 2\n"Other": 1`,
    data: { kind: 'pie', slices: [{ name, value: 2 }, { name: 'Other', value: 1 }] },
  })
}

test('a longer legend fits the phone at the first readable text size', async () => {
  // At 18 the drawing is 508 px wide, so the letters would be 11.6 px. At 20 they fit.
  const { compact } = value(await prepare(named('W'.repeat(26)))).layouts
  readable(compact, 328)
  assert.equal(compact.width, 328)
  assert.match(compact.picture.svg, /font-size="20"/)
})

test('the full name stays legible even when a phone has to scroll', async () => {
  const name = 'W'.repeat(80)
  const { wide, compact } = value(await prepare(named(name), 720)).layouts
  for (const [drawing, column] of [[wide, 720], [compact, 328]]) {
    readable(drawing, column)
    assert.ok(drawing.picture.svg.includes(name))
    assert.ok(drawing.width > column)
  }
})

const more = Array.from({ length: 25 }, (_, i) => ({ name: 'Call ' + i, value: 1 }))
const [color] = paintedPieScene.picture.own
for (const [what, changes, code = 'E_LAYOUT'] of [
  ['front matter', { source: '---\nconfig:\n  fontFamily: serif\n  pie:\n    width: 100\n---\npie\n"A":1' }],
  ['a directive', { source: 'pie\n%%{init: {"securityLevel":"loose"}}%%\n"A":1' }],
  ['an invalid statement', { source: 'pie\n"A" 1' }],
  ['a different kind', { kind: 'journey' }],
  ['another kind’s option', { options: { width: 100 } }],
  ['an unsafe key', { options: { themeCSS: 'body {}' } }],
  ['the wrong type', { options: { textPosition: true } }],
  ['a hole larger than 90%', { options: { donutHole: 0.91 } }],
  ['a stroke beyond 12 px', { options: { pieStrokeWidth: 13 } }],
  ['an unknown legend position', { options: { legendPosition: 'under' } }],
  ['an unknown color variable', { own: [{ ...color, name: 'primaryColor' }] }],
  ['an invalid color', { own: [{ ...color, color: 'url(x)' }] }],
  ['25 slices', { source: 'pie\n' + more.map(({ name }) => `"${name}":1`).join('\n'),
    data: { kind: 'pie', slices: more } }, 'E_LIMIT'],
])
  for (const [entry, run] of [['layout', layout], ['prepare', prepare]])
    test(entry + ' refuses ' + what + ' in a supplied view', async () => {
      const answer = await run(withPicture(changes), 720)
      assert.equal(answer.ok, false)
      assert.deepEqual(answer.diagnostics.map((d) => d.code), [code])
      const [problem] = answer.diagnostics
      assert.notEqual(problem.message, 'Layout failed while placing this graph.', problem.cause?.message)
      assert.ok(problem.message && problem.repair)
    })

test('a fresh worker thread and Node produce the same drawing bytes', async (t) => {
  const worker = new Worker(`
    import { parentPort, workerData } from 'node:worker_threads'
    import { layout } from 'relay-diagrams/layout'
    parentPort.postMessage(await layout(workerData, 720))
  `, { eval: true, workerData: pieView })
  t.after(() => worker.terminate())
  const [answer] = await once(worker, 'message')
  assert.equal(value(answer).picture.svg, (await draw(pieView, 720)).picture.svg)
})

for (const [label, shown = label] of [
  ['<script>'], ['</text></svg>'], ['<img onerror>'], ['[x](javascript:alert)'], ['url(https://example.test)'],
  ['`[x](javascript:alert)`', 'x'], ['`[Site](https://example.test)`', 'Site'],
])
  test('a label stays text in the marked drawing: ' + label, async () => {
    const { picture: { svg } } = await draw(named(label, shown), 1088)
    assert.doesNotMatch(svg, /<a\b|<style\b|\s(?:\w+:)?href\s*=|\sstyle\s*=/i)
    const words = (node) => typeof node === 'string' ? node : node.children.map(words).join('')
    const labels = (node) => node.name === 'text' ? [words(node)] : (node.children ?? []).flatMap(labels)
    assert.ok(labels(parseMarked(svg, 0)).includes(shown), svg)
  })

for (const mode of ['wide', 'phone'])
  test('the ' + mode + ' pie gives its complete tree', () => {
    assert.deepEqual(parseMarked(pieDrawings[mode], 0), pieTrees[mode])
  })

const inside = (markup) => shiftedDrawing.replace('</svg>', markup + '</svg>')
const attribute = (text) => inside(`<path ${text}/>`)
const group = (depth) => inside('<g>'.repeat(depth) + '</g>'.repeat(depth))
const limit = 256 * 1024
const room = limit - Buffer.byteLength(inside('<text></text>'))
const full = inside('<text>' + 'é'.repeat(Math.floor(room / 2)) + 'x'.repeat(room % 2) + '</text>')

test('the five XML entities are text and the second of two colors is available', () => {
  const svg = inside('<text fill="@own1">&lt;&gt;&amp;&quot;&apos;</text>')
  const last = parseMarked(svg, 2).children.at(-1)
  assert.deepEqual(last, { name: 'text', attributes: { fill: 'own1' }, children: ['<>&"\''] })
})

test('a drawing of exactly 256 KiB in UTF-8 fits', () => {
  assert.equal(Buffer.byteLength(full), limit)
  assert.ok(parseMarked(full, 0))
})

for (const [what, svg] of [
  ['unknown element', inside('<foreignObject/>')],
  ['active element', inside('<script/>')],
  ['event on the root', shiftedDrawing.replace('<svg ', '<svg onload="run()" ')],
  ['link target', attribute('href="https://example.test"')],
  ['another font', attribute('font-family="serif"')],
  ['event attribute', attribute('onload="run()"')],
  ['style', attribute('style="fill:red"')],
  ['external paint', attribute('fill="url(https://example.test)"')],
  ['literal color', attribute('stroke="#123456"')],
  ['unknown role', attribute('fill="@fill13"')],
  ['third of two authored colors', attribute('stroke="@own2"')],
  ['entity name', inside('<text>&nbsp;</text>')],
  ['numeric character reference', inside('<text>&#60;</text>')],
  ['text outside a text element', inside('<g>words</g>')],
  ['second root', shiftedDrawing + shiftedDrawing],
  ['comment', inside('<!--comment-->')],
  ['CDATA', inside('<text><![CDATA[hello]]></text>')],
  ['wrong nesting', inside('<g><text></g></text>')],
  ['duplicate attribute', attribute('fill="none" fill="@ink"')],
  ['unquoted value', attribute('fill=none')],
  ['nonbreaking space as a separator', attribute('fill="none"\u00a0stroke="none"')],
  ['vertical tab after a tag name', inside('<g\v/>')],
  ['line separator hiding an event', attribute('fill="none"\u2028onload="run()"')],
  ['broken transform', attribute('transform="translate(1,2)scale("')],
  ['nonfinite coordinate', attribute('x="1e999"')],
  ['zero width', shiftedDrawing.replace('200 100', '0 100')],
  ['negative height', shiftedDrawing.replace('200 100', '200 -1')],
  ['a flat list of too many elements', inside('<g/>'.repeat(50000))],
  ['excessive depth', group(10000)],
  ['one byte past 256 KiB', full.replace('</text></svg>', 'x</text></svg>')],
])
  test('the marked drawing reader refuses ' + what, () => {
    assert.equal(parseMarked(svg, 2), undefined)
  })

test('a long, almost valid transform cannot tie up the reader', () => {
  // A timeout on the test cannot interrupt a synchronous regular expression.
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { parseMarked } from './dist/picture/svg.js'
    const template = ${JSON.stringify(attribute('transform="translate(NUMBER!)"'))}
    const svg = template.replace('NUMBER', '1'.repeat(200000))
    console.log(parseMarked(svg, 0) === undefined)
  `], { encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL' })
  assert.equal(output.trim(), 'true')
})
