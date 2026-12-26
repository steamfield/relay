/** Long labels through publication, layout and the reader's wire format. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeScene, encodeScene, decodeIndex } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const fence = (source) => '~~~mermaid\n' + source + '\n~~~\n'
const full = 'Check the customer record and '.repeat(9) + 'confirm the account number now'
const roundTrip = (scene) => value(decodeScene(value(encodeScene(scene))))
const sequence = 'sequenceDiagram\n%%@relay 1\n'

for (const [kind, source] of [
  ['part name', (a, b) => 'flowchart TD\nx[' + a + '] --> y@{ label: "' + b + '" }'],
  ['message', (a, b) => sequence + 'A->>B: ' + a + '\nB->>A: ' + b],
]) {
  test('one warning counts both long ' + kind + 's at the first label', () => {
    const first = 'x'.repeat(80) + '🌲'
    const markdown = fence(source(first, full))
    const { diagnostics } = value(compileDocument(markdown, { mode: 'plain' }))
    assert.deepEqual(diagnostics.map(({ code, severity, message, range }) =>
      [code, severity, message, markdown.slice(range.start, range.end)]),
    [['W_LONG', 'warning', '2 ' + kind + 's are longer than 80 characters.', first]])
    assert.match(diagnostics[0].repair, /subtitle.*text around/)
    const short = fence(source('x'.repeat(80), 'ok'))
    assert.deepEqual(value(compileDocument(short, { mode: 'plain' })).diagnostics, [])
  })

  test('a 301-character ' + kind + ' points to the entire label', async () => {
    const name = full + '🌲'
    const written = source(name, 'ok')
    const refused = await compile(written)
    assert.equal(refused.ok, false)
    assert.deepEqual(refused.diagnostics.map(({ code, range }) =>
      [code, written.slice(range.start, range.end)]), [['E_LIMIT', name]])
  })
}

test('the last line of a full name fits above the arrow on wide and phone pages', async () => {
  assert.equal(full.length, 300)
  const scene = roundTrip(value(await compile('flowchart TD\na[' + full + '] --> b[Done]')))
  for (const { boxes, routes } of Object.values(scene.layouts)) {
    const box = boxes.find(({ id }) => id === 'a')
    assert.equal(box.lines.join(' '), full)
    assert.ok(box.lines.length > 1)
    assert.ok(box.titleY + 20 * (box.lines.length - 1) + 4 <= box.h)
    assert.equal(routes[0].points[0].y, box.y + box.h)
    assert.ok(box.y + box.h < boxes.find(({ id }) => id === 'b').y)
  }
})

test('the full message wraps above its arrow on wide and phone pages', async () => {
  const scene = roundTrip(value(await compile(sequence + 'A->>B: ' + full)))
  for (const { routes } of Object.values(scene.layouts)) {
    const [{ label, points }] = routes
    assert.equal(label.lines.join(' '), full)
    assert.ok(label.y + 16 * (label.lines.length - 1) < points[0].y)
  }
})

test('six parallel messages retain both names and every word in the caption and transcript', async () => {
  const a = 'a'.repeat(80)
  const b = 'b'.repeat(80)
  const names = 'participant A as ' + a + '\nparticipant B as ' + b
  const messages = Array(6).fill('A->>B: ' + full).join('\nand Notify\n')
  const scene = roundTrip(value(await compile(sequence + names + '\npar Notify\n' + messages + '\nend')))
  const caption = Array(6).fill(a + ' to ' + b + ': ' + full + '.').join(' ')
  assert.deepEqual(scene.story.steps.map((s) => s.caption), [caption])
  assert.deepEqual(scene.transcript.map((s) => s.caption), [caption])
  assert.deepEqual(scene.transcript[0].events, Array(6).fill(a + ' → ' + b + ' · ' + full + ' · Delivered'))
})

const shop = fence('flowchart TD\na[' + full + '] --> b\n%%@relay 1\n%%@view shop "Shop"')

test('an interior inherits the entire part name in the scene and page index', async () => {
  const inside = fence('flowchart TD\nc --> d\n%%@relay 1\n%%@view shop.a')
  const { diagnostics, roots } = value(await prepareDocument(shop + inside))
  assert.deepEqual(diagnostics.map((d) => d.code), ['W_LONG'])
  const [{ views, html }] = roots
  assert.equal(roundTrip(views[1].scene).title, full)
  const index = html.match(/data-relay-index>(.*?)<\/script>/s)[1]
  assert.equal(value(decodeIndex(index)).views[1].title, full)
})

test('the published Gantt task names the entire part it changes', async () => {
  const plan = fence('gantt\n%%@relay 1\n%%@view plan\n%%@changes fix shop.a\nRepair :fix, 2027-01-01, 1d')
  const { diagnostics, roots } = value(await prepareDocument(plan + shop))
  assert.deepEqual(diagnostics.map((d) => d.code), ['W_LONG'])
  assert.equal(roundTrip(roots[0].views[0].scene).plan.tasks[0].changes.parts[0].name, full)
  const script = roots[0].html.match(/data-relay-plan>(.*?)<\/script>/s)[1]
  assert.deepEqual(JSON.parse(script).tasks[0].parts, [{ id: 'a', name: full }])
})
