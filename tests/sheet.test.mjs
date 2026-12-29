/** Every drawing of a document on one page, and the pictures `npm run diagrams` makes of them. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { checkMarkdown, drawView, renderSheet } from '@steamfield/relay/author'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

const fence = (...lines) => ['```mermaid', 'flowchart LR', ...lines, '```', ''].join('\n')

/** The outer drawing fits 640 px and the one inside Orders doesn't. The bank store gives the first a legend. */
const shop = [
  fence('web[Website] --> orders[Orders] --> bank[(Bank)]', '%%@relay 1', '%%@view shop "Online shop"'),
  fence(
    'web[Website] --> intake[Order intake] --> rules[Business rules] --> writer[Order writer] --> bank[Bank]',
    '%%@relay 1',
    '%%@view shop.orders',
  ),
].join('\n')
const plain = fence('radio[Radio] --> speaker[Speaker]', '%%@relay 1')
const NARROW = 640

const rootsOf = async (markdown, width = 1088) => value(await prepareDocument(markdown, { width })).roots

/** Returns the title and the line of facts above each drawing. */
const captions = (html) =>
  [...html.matchAll(/<article><h\d>(.*?)<\/h\d><p>(.*?)<\/p>/g)].map(([, title, facts]) => [title, ...facts.split(' · ')])

test('every view appears once, in order, with its path, parts, size and what became of its direction', async () => {
  const markdown = shop + '\n' + plain
  const { html } = value(renderSheet(await rootsOf(markdown, NARROW), { column: NARROW }))
  const [[outer, inner], [radio]] = value(await checkMarkdown(markdown, NARROW)).diagrams
  const size = ({ wide }) => wide.width + ' x ' + wide.height
  assert.match(html, /<h1>3 diagrams, 8 parts, checked for a 640 px column<\/h1>/)
  assert.deepEqual(captions(html), [
    ['Online shop', 'shop', '3 parts', size(outer)],
    ['Orders', 'shop.orders', '3 parts', size(inner), 'turned, needs ' + inner.fit.needs],
    ['Untitled diagram', 'line ' + radio.line, '2 parts', size(radio)],
  ])
})

test('a picture is as large as its drawing and the legend under it', async () => {
  const roots = await rootsOf(shop)
  const [picture] = value(renderSheet(roots)).pictures
  const { width, height } = roots[0].views[0].scene.layouts.wide
  const ONE_ROW_LEGEND = 54
  assert.deepEqual([picture.width, picture.height], [width, height + ONE_ROW_LEGEND])
})

test('a phone sheet shows the phone drawings and their sizes', async () => {
  const roots = await rootsOf(plain)
  const { html, pictures } = value(renderSheet(roots, { layout: 'compact' }))
  const [[{ phone }]] = value(await checkMarkdown(plain)).diagrams
  const { width, height } = roots[0].views[0].scene.layouts.compact
  assert.match(html, /<h1>1 diagram, 2 parts, drawn for a phone<\/h1>/)
  assert.deepEqual(captions(html), [['Untitled diagram', 'line 1', '2 parts', `phone ${phone.width} x ${phone.height}`]])
  assert.deepEqual(pictures.map((p) => [p.width, p.height]), [[width, height]])
})

test('a dark sheet is dark around its drawings and in them', async () => {
  const { html, pictures } = value(renderSheet(await rootsOf(plain), { mode: 'dark' }))
  assert.match(html, /body\{margin:0;background:#141b19;/)
  assert.match(pictures[0].html, /body\{margin:0;background:#141b19;.*<rect [^>]*fill="#141b19"/)
})

test('pictures are named by path, and only a name already taken gets a number', async () => {
  const markdown = [shop, plain, shop.replaceAll('orders', 'Orders'), plain].join('\nProse between two diagrams.\n\n')
  const { pictures } = value(renderSheet(await rootsOf(markdown)))
  assert.deepEqual(
    pictures.map(({ name }) => name),
    ['shop.png', 'shop.orders.png', 'diagram.png', 'shop-2.png', 'shop.Orders-2.png', 'diagram-2.png'],
  )
})

test('a nested picture shows the requested step at the size of the same view on the sheet', async () => {
  const roots = await rootsOf(document('Examples/checkout'))
  const options = { layout: 'compact', mode: 'dark' }
  const [, payments] = value(renderSheet(roots, options)).pictures
  const view = 'shop.payments'
  assert.deepEqual(value(drawView(roots, { view, ...options })), payments)
  const { html, ...picture } = value(drawView(roots, { view, step: 'charge', ...options }))
  assert.deepEqual(picture, { name: 'shop.payments.png', width: payments.width, height: payments.height })
  assert.match(html, /Payments asks the bank to charge the card/)
  assert.doesNotMatch(payments.html, /Payments asks the bank to charge the card/)
})

for (const [option, message, repair] of [
  [{ view: 'shop.bank' }, 'There is no diagram called shop.bank.', 'Use one of: shop, shop.payments.'],
  [{ view: 'shop.payments', step: 'pay' }, 'There is no step called pay.', 'Use one of: charge, answer.'],
  [{ view: 'shop.payments', step: 2 }, 'There is no step called 2.', 'Use one of: charge, answer.'],
])
  test(`drawView lists alternatives for ${option.step ? 'step ' + option.step : 'view ' + option.view}`, async () => {
    const roots = await rootsOf(document('Examples/checkout'))
    assert.deepEqual(drawView(roots, option), {
      ok: false,
      diagnostics: [{ code: 'E_REFERENCE', severity: 'error', message, repair }],
    })
  })

test('two diagrams with the same path are told apart by their lines', async () => {
  const roots = await rootsOf(shop + '\nMore shops\n\n' + shop.replace('Online shop', 'Other shop'))
  assert.equal(roots.length, 2)
  const { ok, diagnostics: [{ message, repair }] } = drawView(roots, { view: 'shop' })
  assert.deepEqual([ok, message], [false, '2 diagrams are called shop.'])
  const [first, second] = roots.map(({ views }) => 'line ' + views[0].range.line)
  assert.equal(repair, `Use the line of the one you mean: ${first}, ${second}.`)
  const picture = value(drawView(roots, { view: first }))
  assert.match(picture.html, /<title>Online shop<\/title>/)
  assert.deepEqual(value(drawView(roots)), picture)
  assert.match(value(drawView(roots, { view: second })).html, /<title>Other shop<\/title>/)
})

for (const [body, description] of [
  ['flowchart LR\nA --> B\n%%@relay 1', 'A → B'],
  ['sequenceDiagram\n%%@relay 1\nA->>B: Hi', 'A → B: Hi'],
  ['stateDiagram-v2\nIdle --> Busy\n%%@relay 1', 'Idle goes to Busy'],
  ['erDiagram\nUSER ||--o{ ORDER : places\n%%@relay 1', 'One USER places any number of ORDER'],
  ['classDiagram\nCat --|> Pet\n%%@relay 1', 'Cat is a kind of Pet'],
  ['gantt\nBuild :build, 2026-01-01, 3d\n%%@relay 1', 'Build, 1 to 3 January'],
])
  test(`drawView returns the sheet picture for ${body.split('\n')[0]}`, async () => {
    const roots = await rootsOf(`~~~mermaid\n${body}\n~~~\n`)
    const picture = value(drawView(roots))
    assert.ok(picture.html.includes(description), description)
    assert.deepEqual(picture, value(renderSheet(roots)).pictures[0])
  })

test('markup in a title is shown as it was written', async () => {
  // Relay's own syntax refuses angle brackets, but a caller can pass roots it prepared another way.
  const [root] = await rootsOf(plain)
  const [view] = root.views
  const titled = { ...root, views: [{ ...view, scene: { ...view.scene, title: 'Q & A, <b>2</b>, "loud"' } }] }
  const { html, pictures } = value(renderSheet([titled]))
  const written = 'Q &amp; A, &lt;b&gt;2&lt;/b&gt;, &quot;loud&quot;'
  assert.equal(captions(html)[0][0], written)
  assert.ok(html.includes(`<img alt="${written}"`))
  assert.ok(pictures[0].html.includes(`<title>${written}</title><style>`))
})

test('a document with nothing to draw gives a page that says so', () => {
  const { html, pictures } = value(renderSheet([]))
  assert.match(html, /<body><h1>There are no diagrams to show\.<\/h1><\/body>/)
  assert.deepEqual(pictures, [])
  assert.deepEqual(value(renderSheet([{ views: [] }])).pictures, [])
})

for (const [mistake, roots, options] of [
  ['an unknown layout', [], { layout: 'tablet' }],
  ['an unknown mode', [], { mode: 'sepia' }],
  ['an unknown option', [], { width: 640 }],
  ['a column no document can have', [], { column: 0 }],
  ['a publication instead of its roots', { roots: [] }, {}],
  ['one root instead of a list', (await rootsOf(plain))[0].views, {}],
  ['a view that was never prepared', [{ views: [{}] }], {}],
])
  test(`${mistake} is refused`, () => {
    const refused = renderSheet(roots, options)
    assert.equal(refused.ok, false)
    assert.deepEqual(refused.diagnostics.map(({ code }) => code), ['E_INPUT'])
  })

/** Runs `npm run diagrams` on a document without the build, and resolves with how it ended. */
async function runDiagrams(t, markdown, ...options) {
  const folder = await mkdtemp(join(tmpdir(), 'relay-sheet-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const file = join(folder, 'notes.md')
  const out = join(folder, 'new', 'pictures')
  await writeFile(file, markdown)
  const args = [join(import.meta.dirname, '../scripts/author.mjs'), file, ...options.map((o) => (o === 'OUT' ? out : o))]
  const ended = await new Promise((resolve) =>
    execFile(process.execPath, args, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr })),
  )
  return { ...ended, out }
}

/** Reads a PNG's width and height from its header. */
async function pngSize(file) {
  const bytes = await readFile(file)
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

test('--out writes a page whose drawings all load by themselves, and one picture per view at its own size', async (t) => {
  const { code, stdout, stderr, out } = await runDiagrams(t, shop, '--out', 'OUT')
  assert.deepEqual({ code, stderr, last: stdout.trimEnd().split('\n').at(-1) }, { code: 0, stderr: '', last: out })
  assert.deepEqual((await readdir(out)).sort(), ['index.html', 'shop.orders.png', 'shop.png'])
  const { pictures } = value(renderSheet(await rootsOf(shop)))
  for (const { name, width, height } of pictures) assert.deepEqual(await pngSize(join(out, name)), [width, height], name)

  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const requests = []
  page.on('request', (request) => requests.push(request.url()))
  const address = pathToFileURL(join(out, 'index.html')).href
  await page.goto(address)
  assert.deepEqual(requests.filter((url) => !url.startsWith('data:')), [address])
  assert.equal(await page.locator('script').count(), 0)
  const loaded = await page.locator('img').evaluateAll((images) => images.map((i) => [i.naturalWidth, i.naturalHeight]))
  assert.deepEqual(loaded, pictures.map(({ width, height }) => [width, height]))
})

test('--phone pictures the phone drawings, and an error elsewhere in the file still fails the run', async (t) => {
  const broken = fence('a[One] --> b[Two]', '%%@relay 1', '%%@kind nobody client')
  const { code, stdout, out } = await runDiagrams(t, plain + '\n' + broken, '--out', 'OUT', '--phone')
  assert.equal(code, 1)
  assert.match(stdout, / error E_REFERENCE Unknown node nobody\./)
  const [{ width, height }] = value(renderSheet(await rootsOf(plain), { layout: 'compact' })).pictures
  assert.deepEqual((await readdir(out)).sort(), ['diagram.png', 'index.html'])
  assert.deepEqual(await pngSize(join(out, 'diagram.png')), [width, height])
})

test('--phone without a folder is refused, since it would change nothing', async (t) => {
  const { code, stdout, stderr } = await runDiagrams(t, plain, '--phone')
  assert.deepEqual({ code, stdout }, { code: 1, stdout: '' })
  assert.match(stderr, /--phone needs a folder for its pictures\./)
})

test('the sheet reports color warnings once for all its pictures', async () => {
  const colors = { light: { action: '#ffe680' } }
  const sheet = value(renderSheet(await rootsOf(shop), { colors }))
  assert.deepEqual(sheet.warnings.map(({ code }) => code), ['W_CONTRAST', 'W_COLORS'])
})

test('a sheet with team colors checks the scene before applying the palette', async () => {
  const roots = await rootsOf(plain)
  const view = roots[0].views[0]
  let reads = 0
  view.scene = { ...view.scene, get palette() { reads++ } }
  const sheet = renderSheet(roots, { colors: { light: { store: '#ffd6a5' } } })
  assert.equal(reads, 0)
  assert.equal(sheet.diagnostics[0].code, 'E_PAYLOAD')
})

test('a view named like a Windows device gets a picture that Windows can save', async () => {
  const text = fence('a --> b', '%%@relay 1', '%%@view NUL "Nothing"') + '\n' + fence('c --> d', '%%@relay 1', '%%@view NUL.a')
  const names = value(renderSheet(await rootsOf(text))).pictures.map(({ name }) => name)
  assert.deepEqual(names, ['NUL_.png', 'NUL_.a.png'])
})

test('one view can be asked for by the path a summary gives', async () => {
  const roots = await rootsOf(fence('a --> b', '%%@relay 1', '%%@view "api.v2" "API"'))
  assert.equal(value(drawView(roots, { view: 'api%2Ev2' })).name, 'api%2Ev2.png')
})

test('a view named with half a character is refused like any other unknown one', async () => {
  const { ok, diagnostics } = drawView(await rootsOf(plain), { view: '"\ud800"' })
  assert.deepEqual(
    [ok, diagnostics[0].code, diagnostics[0].message],
    [false, 'E_REFERENCE', 'There is no diagram called "\ufffd".'],
  )
})
