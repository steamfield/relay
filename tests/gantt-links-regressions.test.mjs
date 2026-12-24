/** Which error a task's warning points at, and where a click on the published page goes. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

const fence = (...lines) => ['~~~mermaid', ...lines, '~~~', ''].join('\n')
const flow = (view, ...graph) => fence('flowchart LR', ...graph, '%%@relay 1', '%%@view ' + view)
const plan = (target, path = 'plan') => fence(
  'gantt', '%%@relay 1', '%%@view ' + path, '%%@changes provider ' + target, 'Move cards :provider, 2027-01-04, 5d',
)
// These labels leave no room for the links in a playing diagram.
const crowd = Array.from({ length: 9 }, (_, i) =>
  Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`)).flat()
const broken = (view) => flow(view, 'p0[Payments]', ...crowd).replace(/~~~\n$/, '%%@step count "Count"\n~~~\n')
const problems = ({ diagnostics }) => diagnostics.map(({ code, message, repair }) => [code, message, repair])
const layoutError = ['E_LAYOUT', 'No room for Payments.', 'Widen the diagram or split the graph.']

test('when the diagram around the target failed, the repair names that one', async () => {
  const source = plan('shop.p0.retries') + broken('shop "Online shop"') +
    flow('shop.p0', 'retries --> cards')
  assert.deepEqual(problems(value(await prepareDocument(source))), [
    ['W_LINK', 'Payments couldn’t be drawn, so this task leads nowhere.', 'Fix the error in shop first.'],
    layoutError,
  ])
})

test('when only a diagram between them failed, the repair names it the way an author writes it', async () => {
  const source = plan('shop."api.v2".p0.retries') +
    flow('shop "Online shop"', 'orders --> api.v2[API]') +
    broken('shop."api.v2"') + flow('shop."api.v2".p0', 'retries --> cards')
  assert.deepEqual(problems(value(await prepareDocument(source))), [
    ['W_LINK', 'Payments couldn’t be drawn, so this task leads nowhere.', 'Fix the error in shop."api.v2" first.'],
    layoutError,
  ])
})

test('when a diagram beside the target could not be written, the repair names that one', async (t) => {
  const encode = JSON.stringify
  t.mock.method(JSON, 'stringify', (data, ...args) => {
    if (data?.path === 'shop.launch' && data.tasks) throw new Error('Cannot serialize this figure')
    return encode(data, ...args)
  })
  const source = plan('shop.payments') + flow('shop "Online shop"', 'launch --> payments') +
    plan('shop.payments', 'shop.launch')
  const result = value(await prepareDocument(source))
  assert.deepEqual(result.roots.map(({ path }) => path), ['plan'])
  assert.deepEqual(problems(result)[0],
    ['W_LINK', 'Online shop couldn’t be drawn, so this task leads nowhere.', 'Fix the error in shop.launch first.'])
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]),
    [['W_LINK', 'plan'], ['E_PAYLOAD', 'shop.launch']])
})

let browser
after(() => browser?.close())
const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')

for (const [name, width] of [['desktop', 1280], ['phone', 390]])
  test(`without scripts, a click on a task or on its words goes to the shop and Back returns, on a ${name}`, async (t) => {
    const { roots } = value(await prepareDocument(document('Examples/plan'), { strict: true }))
    const [schedule, shop] = roots
    browser ??= await chromium.launch()
    const page = await browser.newPage({ viewport: { width, height: 800 }, javaScriptEnabled: false })
    t.after(() => page.close())
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style>` +
      schedule.html + '<div style="height:1500px"></div>' + shop.html + '<div style="height:1500px"></div>'
    await page.route('http://relay.test/', (route) => route.fulfill({ contentType: 'text/html', body: html }))
    await page.goto('http://relay.test/')
    const target = page.locator('#' + shop.views[0].id)
    const places = ['.relay-map [data-node="provider"] a:visible', 'figcaption a[data-task="provider"]']
    for (const place of places) {
      await page.locator(place).click()
      await page.waitForURL('http://relay.test/#' + shop.views[0].id)
      assert.ok(Math.abs((await target.boundingBox()).y) < 1)
      await page.goBack()
      await page.waitForURL('http://relay.test/')
    }
  })

test('a new name for a deeper part changes what a live build compares, though the drawing says the same', async () => {
  const source = (label) => plan('shop.payments.retries shop.orders') +
    flow('shop "Online shop"', 'orders --> payments') + flow('shop.payments', `retries[${label}] --> cards`)
  const [before, after] = await Promise.all(['Retries', 'Refunds'].map(async (label) =>
    value(await prepareDocument(source(label))).roots[0]))
  assert.ok(after.html.includes('Changes Refunds, inside payments, and orders'))
  assert.notEqual(before.ties, after.ties)
})

test('problems are in the order of the source, in a strict build too', async () => {
  const source = plan('shop.unknown') + flow('shop "Online shop"', 'orders --> payments') +
    plan('shop.payments', 'later').replace('5d', 'soon')
  const strict = await prepareDocument(source, { strict: true })
  assert.equal(strict.ok, false)
  for (const result of [strict, value(await prepareDocument(source))])
    assert.deepEqual(result.diagnostics.map(({ code }) => code), ['E_REFERENCE', 'E_SYNTAX'])
})
