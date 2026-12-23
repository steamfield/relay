/** A Gantt chart, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from 'relay-diagrams'
import { validateScene } from 'relay-diagrams/payload'
import { prepareDocument } from 'relay-diagrams/publish'
import { renderMarkdown } from 'relay-diagrams/reader'
import { document, value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const fence = (body) => '# Checkout\n\n~~~mermaid\n' + body + '~~~\n'
const words = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, '')

test('a published scene can hold a plan of ten tasks and one of 26', () => {
  for (const { scene } of [plan, longPlan]) assert.deepEqual(value(validateScene(scene)), scene)
})

test('a plan compiles to its tasks, sections and links, with a drawing for each width', async () => {
  for (const { source, view, wide } of [plan, longPlan]) {
    const { layouts, version, metrics, focus, transcript, ...compiled } = value(await compile(source))
    assert.deepEqual(compiled, view)
    for (const { boxes, groups, routes, plan } of Object.values(layouts)) {
      assert.deepEqual([boxes.length, groups.length, routes], [view.nodes.length, view.groups.length, []])
      assert.deepEqual([plan.first, plan.last], [wide.plan.first, wide.plan.last])
    }
  }
})

test('its figure draws every task and says when each one is', async () => {
  const html = value(renderFigure(value(await compile(plan.source)), { instanceId: 'plan' }))
  assert.match(html, /<figure[^>]* data-type="gantt"/)
  const drawings = html.match(/<svg[\s\S]*?<\/svg>/g)
  assert.equal(drawings.length, 2)
  for (const svg of drawings)
    assert.deepEqual(
      [...svg.matchAll(/data-node="(\w+)"/g)].map(([, id]) => id),
      ['retries', 'provider', 'old', 'carts', 'dates', 'email', 'test', 'help', 'fix', 'open'],
    )
  for (const sentence of [
    'This plan runs from 4 January to 11 February 2027.',
    'Move to the new card provider, 11 to 22 January, under way, critical.',
    'Switch the old one off, 25 January, key date, after Move to the new card provider.',
  ])
    assert.ok(words(html).includes(sentence), sentence)
})

test('a phone shows a long plan in sections, open where something is under way', async () => {
  const html = value(renderFigure(value(await compile(longPlan.source)), { instanceId: 'shop' }))
  assert.deepEqual(
    [...html.matchAll(/<details[^>]*>/g)].map(([tag]) => / open\b/.test(tag)),
    [false, true, true, false, false],
  )
})

test('a document draws a marked plan, and an unmarked one only when it is asked to', async () => {
  const drawn = async (body, options) => value(await prepareDocument(fence(body), options)).roots.length
  assert.equal(await drawn(plan.source + '%%@relay 1\n', {}), 1)
  assert.equal(await drawn(plan.source, {}), 0)
  assert.equal(await drawn(plan.source, { plain: true }), 1)
})

test('the example draws a plan and the shop it is about', async () => {
  const { roots, diagnostics } = value(await prepareDocument(document('Examples/plan'), { strict: true }))
  assert.deepEqual(diagnostics, [])
  assert.equal(roots.length, 2)
  for (const dates of ['4 to 8 January', '11 to 22 January', '25 January']) assert.ok(words(roots[0].html).includes(dates), dates)
})

test('Read draws a plan without the Relay line', async () => {
  const article = value(await renderMarkdown(fence(plan.source), { instanceId: 'doc', plain: true }))
  assert.match(article.html, /data-node="provider"/)
  assert.deepEqual(article.diagnostics, [])
})
