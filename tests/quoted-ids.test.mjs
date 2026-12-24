/** Parts whose ID a command has to quote: renamed, opened, borrowed, linked to and returned to. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { checkMarkdown, describe, partAt, renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeIndex, encodeIndex } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const fence = (graph, ...commands) =>
  ['```mermaid', 'flowchart LR', graph, '%%@relay 1', ...commands, '```', ''].join('\n')

/** The part `api.v2` sits beside a part `api` that opens a part `v2`, so a careless path means either. */
const shop = [
  fence('web[Website] --> api.v2[New API]\nweb --> api[Old API]\napi.v2 --> pay/bank[Bank]', '%%@view shop "Shop"', '%%@step ask "Ask"', '%%@send web -> "api.v2" "Order"'),
  fence('web --> v2[Orders]', '%%@view shop.api'),
  fence('web --> v2[Prices]', '%%@view shop."api.v2"'),
  fence('form[Form] --> note[Note]', '%%@view shop.api.v2'),
  fence('rules[Rules] --> bank[Bank]', '%%@view shop."api.v2".v2', '%%@same bank shop."pay/bank"'),
].join('\n')

const viewsOf = (markdown) => value(compileDocument(markdown, { strict: true })).roots.flatMap((root) => root.views)
const rename = (markdown, view, id, next) =>
  renamePart(value(compileDocument(markdown)), { root: 0, view, id }, next)
const commandsNaming = (markdown, text) =>
  markdown.split('\n').filter((line) => line.startsWith('%%@') && line.includes(text))
const indexOf = async (markdown) =>
  value(decodeIndex(value(await prepareDocument(markdown, { strict: true })).roots[0].html.match(/data-relay-index>([^<]+)/)[1]))

let browser, code
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    entryPoints: ['dist/explorer/index.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  code = bundle.outputFiles[0].text
})
after(() => browser?.close())

test('a dot inside an ID never splits a path', () => {
  assert.deepEqual(
    viewsOf(shop).map(({ path, title }) => [path, title]),
    [
      ['shop', 'Shop'],
      ['shop.api', 'Old API'],
      ['shop.api%2Ev2', 'New API'],
      ['shop.api.v2', 'Orders'],
      ['shop.api%2Ev2.v2', 'Prices'],
    ],
  )
})

test('a page keeps the paths, and refuses a second spelling of one', async () => {
  const index = await indexOf(shop)
  assert.equal(index.views[4].nodes.find(({ id }) => id === 'bank').same, 'shop.pay%2Fbank')
  assert.ok(encodeIndex(index).ok)
  for (const path of ['shop.api%2ev2', 'shop.%61pi%2Ev2', 'shop.api%2', 'shop.api v2', 'shop..v2', 'shop.api/v2']) {
    const changed = structuredClone(index)
    changed.views[2].path = path
    const refused = encodeIndex(changed)
    assert.deepEqual([refused.ok, refused.diagnostics?.[0].location], [false, '$.views[2].path'], path)
  }
})

test('a rename to an ID that needs quotes puts them only where they are needed, and back', () => {
  const { markdown } = value(rename(shop, 'shop', 'api.v2', 'api-v3'))
  assert.match(markdown, /web\[Website\] --> api-v3\[New API\]/)
  assert.deepEqual(commandsNaming(markdown, 'api-v3'), [
    '%%@send web -> api-v3 "Order"',
    '%%@view shop.api-v3',
    '%%@view shop.api-v3.v2',
  ])
  assert.deepEqual(commandsNaming(markdown, 'shop.api.'), ['%%@view shop.api.v2'])
  assert.equal(value(rename(markdown, 'shop', 'api-v3', 'api.v2')).markdown, shop)
  const bank = value(rename(shop, 'shop', 'pay/bank', 'a"b\\c')).markdown
  assert.deepEqual(commandsNaming(bank, '%%@same'), ['%%@same bank shop."a\\"b\\\\c"'])
  assert.ok(compileDocument(bank, { strict: true }).ok)
})

test('a part is found in its quotes, and an ID Mermaid refuses is refused with its reason', () => {
  const offset = shop.indexOf('shop."api.v2".v2') + 'shop."api'.length
  const found = partAt(value(compileDocument(shop)), offset)
  assert.deepEqual([found.view, found.id, shop.slice(found.range.start, found.range.end)], ['shop', 'api.v2', '"api.v2"'])
  const refused = rename(shop, 'shop', 'api.v2', 'api v2')
  assert.equal(refused.ok, false)
  assert.match(refused.diagnostics[0].message, /spaces/)
})

test('people read a path the way they would write it', async () => {
  const text = describe('shop.md', value(await checkMarkdown(shop)))
  assert.match(text, /shop\."api\.v2"/)
  assert.doesNotMatch(text, /%2/)
  const missing = shop.replace('%%@view shop."api.v2".v2', '%%@view shop."api.v2".gone')
  const { diagnostics } = value(compileDocument(missing))
  for (const { message, repair } of diagnostics) assert.doesNotMatch(message + repair, /%2/)
  const orphan = value(compileDocument(shop.replace('%%@view shop."api.v2"\n', '%%@view shop."api.v9"\n'))).diagnostics
  assert.ok(orphan.some(({ message }) => message.includes('shop."api.v2"')), JSON.stringify(orphan))
})

const later = fence('x[X] --> y[Y]', '%%@view shop."pay/bank"')
const unwritable = [
  ['a missing part', 'shop."api.v2".gone', /The part gone is missing/, /"?rules"?|v2/],
  ['a missing view', 'shop."api.v3".gone', /no view shop\."api\.v3"/, /earlier view/],
  ['a later view', 'shop."pay/bank".x', /View shop\."pay\/bank" comes later/, /earlier view/],
  ['a borrowed copy', 'shop."api.v2"."pay/bank"', /shop\."api\.v2"\."pay\/bank" belongs to another view/, /Use shop\."pay\/bank"\./],
]
for (const [name, target, message, repair] of unwritable)
  test('a reference to ' + name + ' is explained with the path as it is written', () => {
    const inside = shop.replace('web --> v2[Prices]', 'web --> v2[Prices]\nv2 --> pay/bank')
    const markdown = inside.replace('%%@same bank shop."pay/bank"', '%%@same bank ' + target) + '\n' + later
    const [problem] = value(compileDocument(markdown)).diagnostics
    assert.match(problem.message, message)
    assert.match(problem.repair, repair)
  })

test('a rename that clashes inside a quoted part names that part as it is written', () => {
  const inside = shop.replace('web --> v2[Prices]', 'web --> v2[Prices]\nv2 --> cost[Cost]')
  const refused = rename(inside, 'shop', 'web', 'cost')
  assert.equal(refused.ok, false)
  assert.match(refused.diagnostics[0].message, /around shop\."api\.v2"\./)
})

async function openPage(t, html) {
  const css = ['figure', 'interactive']
    .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
    .join('\n')
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 }, reducedMotion: 'no-preference' })
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setContent('<style>' + css + '</style>' + html)
  await page.addScriptTag({ content: code })
  await page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    window.explorer = mounted.value
  })
  return { page, errors }
}

test('IDs that JavaScript treats as special open and play like any other', async (t) => {
  const markdown =
    fence('1[First] --> __proto__[Second]\n__proto__ --> constructor[Third]', '%%@view shop "Shop"', '%%@step go "Go"', '%%@send 1 -> __proto__ "Hi"', '%%@state __proto__ running "Reading"', '%%@step last "Last"', '%%@state __proto__ done "Ready"') +
    fence('a[Inside]', '%%@view shop.__proto__')
  const [{ html, views }] = value(await prepareDocument(markdown, { strict: true })).roots
  const [{ scene }] = views
  assert.deepEqual(
    scene.nodes.map(({ id, inside }) => [id, inside]),
    [['1', null], ['__proto__', { type: 'flowchart', count: 1 }], ['constructor', null]],
  )
  assert.deepEqual(Object.keys(scene.story.steps[0].checkpoint).sort(), ['1', '__proto__', 'constructor'])
  const { page, errors } = await openPage(t, html)
  const section = page.locator('section')
  await section.getByRole('button', { name: 'Next step' }).click()
  await section.locator('[data-node="__proto__"]').getByText('Ready').locator('visible=true').waitFor()
  await section.getByRole('button', { name: 'Explore Second', exact: true }).locator('visible=true').first().click()
  assert.equal(await page.evaluate(() => explorer.current()), 'shop.__proto__')
  assert.deepEqual(errors, [])
})

test('a reader opens a part with a dot in its ID, goes deeper, and comes back to it', async (t) => {
  const { html } = value(await prepareDocument(shop, { strict: true })).roots[0]
  const { page, errors } = await openPage(t, html)
  const current = () => page.evaluate(() => explorer.current())
  const press = (name) => page.locator('section').getByRole('button', { name, exact: true }).locator('visible=true').first().click()
  await press('Explore New API')
  assert.equal(await current(), 'shop.api%2Ev2')
  // The camera only runs when it finds the part it zooms into.
  assert.equal(await page.locator('.relay-camera').count(), 1)
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  await press('Explore Prices')
  assert.equal(await current(), 'shop.api%2Ev2.v2')
  await press('Back to New API')
  await press('Back to Shop')
  assert.equal(await current(), 'shop')
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Explore New API')
  await page.evaluate(() => explorer.open('shop.api%2Ev2.v2'))
  assert.equal(await current(), 'shop.api%2Ev2.v2')
  assert.deepEqual(errors, [])
})

test('a part called direction works like any other, as a root and beside a broken view too', () => {
  const [{ nodes }] = viewsOf(fence('direction[Way] --> b', '%%@view shop "Shop"'))
  assert.deepEqual(nodes.map(({ id }) => id), ['direction', 'b'])
  const views = [fence('a --> b', '%%@view direction "Way"'), fence('c -->', '%%@view direction.a'), fence('d --> e', '%%@view direction.b')]
  const { roots, diagnostics } = value(compileDocument(views.join('\n')))
  assert.deepEqual(roots[0].views.map(({ path }) => path), ['direction', 'direction.b'])
  assert.equal(diagnostics.length, 1)
})

test('the repair for a part that needs quotes works when it’s applied', () => {
  const written = (id) => fence('a.b/c --> b', `%%@kind ${id} gateway`)
  const { repair } = value(compileDocument(written('a.b/c'))).diagnostics[0]
  const suggested = repair.match(/quotes: (.+)\.$/)[1]
  assert.deepEqual(value(compileDocument(written(suggested))).diagnostics, [])
})

test('a tab in a quoted ID is refused where it’s written', () => {
  const markdown = fence('a --> b', '%%@view "x\ty" "Shop"')
  const [{ code, message, range }] = value(compileDocument(markdown)).diagnostics
  assert.deepEqual([code, markdown.slice(range.start, range.end)], ['E_SYNTAX', '"x\ty"'])
  assert.match(message, /control character/)
})

test('a statement over two lines after the commands is marked on its first line', () => {
  const markdown = fence('a --> b', 'c -->\nd')
  const [{ message, range }] = value(compileDocument(markdown)).diagnostics
  assert.match(message, /resumes/)
  assert.equal(markdown.slice(range.start, range.end), 'c -->')
})
