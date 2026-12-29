/** What travels in a Playground link and what a reader can recover from it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { decodeLink, destinationOf, diagramsOf, encodeLink, fenceInLink, isLink } from '@steamfield/relay/link'
import { compileDocument } from '@steamfield/relay/markdown'
import { bodies, document, value } from './fixtures.mjs'

const compile = (source, mode = 'marker') => value(compileDocument(source, { mode }))
const fence = (body) => '```mermaid\n' + body + '\n```\n'
const plain = fence('flowchart LR\nCart --> Pay')
const marked = fence('flowchart LR\nPay --> Ship\n%%@relay 1')

test('a raw deflate link preserves emoji and CRLF with or without the leading hash', async () => {
  const markdown = fence('flowchart LR\na[Parcel 📦] --> b').replaceAll('\n', '\r\n')
  const fragment = value(await encodeLink(markdown))
  assert.match(fragment, /^playground\/v1\/[\w-]+$/)
  const bytes = Buffer.from(fragment.split('/')[2], 'base64url')
  assert.equal(inflateRawSync(bytes).toString(), markdown)
  for (const link of [fragment, '#' + fragment]) {
    assert.equal(isLink(link), true)
    assert.equal(value(await decodeLink(link)), markdown)
  }
})

test('a list loses its prose and indentation but keeps the comment and its three backticks', () => {
  const source = '- Private note\n\n  ~~~mermaid\n  flowchart LR\n  %% ```\n  a --> b\n  %%@relay 1\n  ~~~'
  assert.equal(diagramsOf(compile(source)), '````mermaid\nflowchart LR\n%% ```\na --> b\n%%@relay 1\n````\n')
})

test('only plain mode includes an unmarked flowchart', () => {
  assert.equal(diagramsOf(compile(plain, 'marker')), '')
  assert.equal(diagramsOf(compile(plain, 'plain')), plain)
})

test('prose and a skipped fence each keep the surrounding diagrams apart', () => {
  const source = marked + '\nPrivate prose.\n\n' + marked + '\n' + plain + '\n' + marked
  const linked = diagramsOf(compile(source))
  assert.equal(linked, [marked, marked, marked].join('\n---\n\n'))
  assert.equal(compile(linked).roots.length, 3)
})

function views(doc) {
  assert.deepEqual(doc.diagnostics, [])
  // Removing prose moves source ranges, including the ones inside steps and labels.
  const roots = doc.roots.map((root) => root.views)
  const omitRanges = (key, item) => key === 'fence' || /ranges?$/i.test(key) ? undefined : item
  return JSON.parse(JSON.stringify(roots, omitRanges))
}

test('all six diagram types keep their compiled views and Checkout keeps its child sequence', async () => {
  const source = [
    document('Examples/checkout'),
    fence('stateDiagram-v2\n  [*] --> Placed\n%%@relay 1'),
    fence('erDiagram\n  buyer ||--o{ parcel : receives\n%%@relay 1'),
    fence('classDiagram\n  class Order\n%%@relay 1'),
    fence(bodies('Examples/plan')[0].trimEnd()),
  ].join('\n\nPrivate notes.\n\n')
  const original = compile(source)
  const fragment = value(await encodeLink(diagramsOf(original)))
  const linked = views(compile(value(await decodeLink(fragment)), 'plain'))
  assert.deepEqual(linked.map((root) => root.map((view) => view.type ?? 'flowchart')), [
    ['flowchart', 'sequence'], ['state'], ['er'], ['class'], ['gantt'],
  ])
  assert.deepEqual(linked, views(original))
})

async function refused(fragment, code) {
  const decoded = await decodeLink(fragment)
  assert.equal(decoded.ok, false)
  assert.deepEqual(decoded.diagnostics.map((issue) => issue.code), [code])
}

test('an empty fragment and the Playground tab are not links', async () => {
  for (const fragment of ['', '#playground', 'playground/']) {
    assert.equal(isLink(fragment), false)
    await refused(fragment, 'E_INPUT')
  }
})

test('a newer link reaches the reader with a version error', async () => {
  const newer = '#playground/v2/AAAA'
  assert.equal(isLink(newer), true)
  await refused(newer, 'E_UNSUPPORTED')
})

test('cut data and invalid UTF-8 are damaged links', async () => {
  const fragment = value(await encodeLink(plain))
  await refused(fragment.slice(0, -4), 'E_INPUT')
  await refused('playground/v1/' + deflateRawSync(Buffer.of(0xff)).toString('base64url'), 'E_INPUT')
})

test('the reader accepts 2 MiB and stops before a damaged tail past the limit', async () => {
  const limit = 2 * 1024 * 1024
  const full = 'é'.repeat(limit / 2)
  assert.equal(value(await decodeLink(value(await encodeLink(full)))).length, full.length)
  const oversized = deflateRawSync(full + 'x')
  await refused('playground/v1/' + oversized.toString('base64url'), 'E_LIMIT')
  // Reading the whole stream before checking its size would report the truncation instead.
  const cut = deflateRawSync('x'.repeat(3 * 1024 * 1024)).subarray(0, -1)
  await refused('playground/v1/' + cut.toString('base64url'), 'E_LIMIT')
})

test('a fence that was never closed keeps the text it ran into out of the link', () => {
  // The size warning comes first, so nothing else says the fence is open.
  const huge = '~~~mermaid\nflowchart LR\na --> b\n%% ' + 'a'.repeat(33000) + '\n'
  const open = marked + '\nText.\n\n' + huge + '~~\n\n## Notes\n\nPRIVATE\n'
  assert.equal(diagramsOf(compile(open, 'plain')), marked)
  assert.equal(diagramsOf(compile(huge + '~~~\n', 'plain')), '')
  // Four spaces make the last line part of the text, not the end of the fence.
  const indented = marked + '\nText.\n\n' + huge + '\n## Notes\n\nPRIVATE\n\n    ~~~'
  assert.equal(diagramsOf(compile(indented, 'plain')), marked)
})

test('a comment with a very long run of backticks still makes a link', () => {
  const comment = '%% ' + '`a'.repeat(190000)
  const linked = diagramsOf(compile(marked + '\nText.\n\n~~~mermaid\nflowchart LR\n' + comment + '\n~~~\n', 'plain'))
  assert.ok(linked.startsWith(marked))
})

test('a link carries where it opens beside the diagrams, and an older link has no destination', async () => {
  const place = { fence: 2, view: 'commerce."card network"', step: 'paid?&#' }
  const fragment = value(await encodeLink(marked, place))
  assert.deepEqual(destinationOf('#' + fragment), place)
  assert.equal(value(await decodeLink('#' + fragment)), marked)
  assert.deepEqual(destinationOf(value(await encodeLink(marked))), {})
  assert.deepEqual(destinationOf(value(await encodeLink(marked, { step: 'paid' }))), { step: 'paid' })
})

test('a damaged destination never stops the diagrams from opening', async () => {
  const fragment = value(await encodeLink(marked))
  for (const query of ['?', '?fence=0&view=', '?fence=1e3', '?fence=-1&step=', '?&&=%E0%A4%A']) {
    assert.equal(value(await decodeLink(fragment + query)), marked)
    assert.deepEqual(destinationOf(fragment + query), {})
  }
})

test('a fence keeps its own place among the diagrams a link holds', () => {
  const doc = compile([plain, fence('architecture-beta\n  service db'), plain].join('\nText\n\n'), 'warn')
  assert.deepEqual([0, 1, 2, 3].map((index) => fenceInLink(doc, index)), [1, undefined, 2, undefined])
})
