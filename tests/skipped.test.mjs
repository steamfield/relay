/** Which Mermaid fences an author is told Relay left undrawn. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkMarkdown } from '@steamfield/relay/author'
import { compileDocument, skippedIn } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const read = (name) => readFileSync(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
const fence = (body) => '```mermaid\n' + body + '\n```\n'
const drawn = fence('flowchart LR\na --> b')
const skipped = async (markdown, plain = 'warn') => value(await checkMarkdown(markdown, 1088, { plain })).skipped
const unknown = 'Relay doesn’t draw this type of diagram.'

test('the types Relay doesn’t draw are listed with the line each fence starts on', async () => {
  assert.deepEqual(await skipped(read('mixed')), [
    { block: 2, line: 5, type: 'architecture-beta', reason: unknown },
    { block: 3, line: 11, type: 'C4Context', reason: unknown },
  ])
})

test('an ordinary fence with a syntax error is listed with what’s wrong in it', async () => {
  const [only, ...others] = await skipped(read('partial'))
  assert.deepEqual(others, [])
  assert.deepEqual([only.block, only.line, only.type], [2, 5, 'flowchart'])
  assert.ok(only.reason && only.repair)
})

test('front matter, settings and comments before the diagram aren’t taken for its type', async () => {
  const body = '---\ntitle: Sales\n---\n%%{init: {"theme": "dark"}}%%\n%% A note\nquadrantChart\n  x-axis Low --> High'
  assert.deepEqual((await skipped(drawn + '\n' + fence(body))).map(({ type }) => type), ['quadrantChart'])
})

test('an empty fence is listed without a type, and other code isn’t listed', async () => {
  const markdown = drawn + '\n```mermaid\n```\n\n```js\nflowchart()\n```\n'
  assert.deepEqual((await skipped(markdown)).map(({ block, type }) => [block, type]), [[2, '']])
})

test('a fence for another renderer isn’t listed when only marked fences are read', async () => {
  assert.deepEqual(await skipped(read('mixed'), false), [])
})

test('ordinary fences past the limit are each listed', async () => {
  const found = await skipped(Array.from({ length: 52 }, () => drawn).join('\n'))
  assert.deepEqual(found.map(({ block, type }) => [block, type]), [[51, 'flowchart'], [52, 'flowchart']])
  assert.match(found[0].reason, /first 50/)
  assert.equal(found[0].repair, 'Divide the document.')
})

test('a fence with a Relay error is reported as an error and not as skipped', async () => {
  const summary = value(await checkMarkdown(fence('flowchart LR\na --> b[(c)\n%%@relay 1'), 1088, { plain: 'warn' }))
  assert.equal(summary.valid, false)
  assert.deepEqual(summary.skipped, [])
})

test('a layout that failed is listed only once its finding is known', () => {
  const doc = value(compileDocument(drawn, { mode: 'warn' }))
  assert.deepEqual(skippedIn(doc), [])
  assert.deepEqual(skippedIn(doc, [{ code: 'E_LIMIT', message: 'Too wide.', repair: 'Split it.', block: 1 }]), [
    { block: 1, line: 1, type: 'flowchart', reason: 'Too wide.', repair: 'Split it.' },
  ])
})
