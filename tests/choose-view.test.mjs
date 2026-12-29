/** How an author or an agent names one view of a document. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chooseView } from '@steamfield/relay/author'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const roots = async (name) => {
  const source = readFileSync(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
  return value(await prepareDocument(source, { plain: 'warn' })).roots
}
const system = await roots('system')
const twins = await roots('multi')
const said = (result) => [result.ok, result.diagnostics?.[0].message, result.diagnostics?.[0].repair]

test('a path, a line or nothing picks one view, and a known step is accepted', () => {
  assert.equal(value(chooseView(system)).scene.path, 'commerce')
  assert.equal(value(chooseView(system, { view: 'commerce.pay' })).scene.path, 'commerce.pay')
  assert.equal(value(chooseView(system, { view: 'commerce', step: 'paid' })).scene.path, 'commerce')
  const [, second] = twins.flatMap((root) => root.views)
  assert.equal(value(chooseView(twins, { view: 'line 8' })), second)
})

test('a path two views share is refused with the line of each', () => {
  assert.deepEqual(said(chooseView(twins, { view: 'diagram' })), [
    false, '2 diagrams are called diagram.', 'Use the line of the one you mean: line 1, line 8.',
  ])
})

test('an unknown view lists the names that work', () => {
  assert.deepEqual(said(chooseView(twins, { view: 'east' })), [
    false, 'There is no diagram called east.', 'Use one of: line 1, line 8.',
  ])
  assert.deepEqual(said(chooseView([], {})), [
    false, 'There is no diagram to draw.', 'Check the document. Its report says why nothing was drawn.',
  ])
})

test('an unknown step lists the steps, and a view without a story says it has none', () => {
  assert.deepEqual(said(chooseView(system, { step: 'refund' })), [
    false, 'There is no step called refund.', 'Use one of: buy, timeout, paid.',
  ])
  assert.deepEqual(said(chooseView(twins, { step: 'buy' })), [
    false, 'There is no step called buy.', 'This diagram has no steps. Leave the step out.',
  ])
})
