/** Cases where Mermaid's tree says less than its source, or takes something a page can't hold. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const header = 'sequenceDiagram\n'
const read = (body) => value(parse(header + body))
const nested = (openings, body) => [...openings, body, ...openings.map(() => 'end')].join('\n')

/** The code of the only problem, with its line and the text it points at. */
function problem(body) {
  const { ok, diagnostics } = parse(header + body)
  assert.equal(ok, false)
  const [{ code, range }] = diagnostics
  return [code, range.line, (header + body).slice(range.start, range.end)]
}

test('items and branches are numbered in source order, through every level', () => {
  const body = 'Note over A: One\nalt First\nopt Inner\nA->>B: Hi\nend\nelse Second\nNote over A: Two\nend'
  const [note, alt] = read(body).sequence.items
  const [first, second] = alt.branches
  const [opt] = first.items
  assert.deepEqual(
    [note, alt, first, opt, opt.branches[0], second, second.items[0]].map(({ key }) => key),
    ['item-1', 'item-2', 'item-3', 'item-4', 'item-5', 'item-6', 'item-7'],
  )
})

test('eight blocks and rects can be inside each other, and the ninth is an error at its keyword', () => {
  const eight = Array(8).fill('rect blue')
  assert.equal(read(nested(eight, 'A->>B: Hi')).edges.length, 1)
  assert.deepEqual(problem(nested([...eight, 'opt Wait'], 'A->>B: Hi')), ['E_LIMIT', 10, 'opt'])
})

test('a block can have 60 branches, and one more is an error at the block', () => {
  const alt = (count) => 'A->>B: Hi\nalt One\n' + 'else More\n'.repeat(count - 1) + 'end'
  assert.equal(read(alt(60)).sequence.items[1].branches.length, 60)
  assert.deepEqual(problem(alt(61)), ['E_LIMIT', 3, 'alt'])
})

test('more items than a page can hold are an error where they go past the limit', () => {
  const blocks = (count) => 'A->>B: Hi\n' + 'opt\nend\n'.repeat(count)
  assert.equal(read(blocks(450)).sequence.items.length, 451)
  assert.deepEqual(problem(blocks(451)), ['E_LIMIT', 903, 'opt'])
})

test('the text of a branch can have 200 characters, and one more is an error at the text', () => {
  const opt = (length) => 'opt  ' + 'x'.repeat(length) + '\r\nA->>B: Hi\r\nend'
  assert.equal(read(opt(200)).sequence.items[0].branches[0].text, 'x'.repeat(200))
  assert.deepEqual(problem(opt(201)), ['E_LIMIT', 2, 'x'.repeat(201)])
})

test('a note without text is left out with a warning, and its participant stays', () => {
  const { nodes, sequence, warnings } = read('Note over A:')
  assert.deepEqual([nodes.map(({ id }) => id), sequence.items], [['A'], []])
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 2]])
})

for (const [heading, id, label, warnings] of [
  ['transparent Shop', 'Shop', 'Shop', 0],
  ['red red team', 'red team', 'red team', 0],
  ['blue', 'box-1', '', 0],
  ['wrap: Orders #35;1<br/>and mail', 'Orders #1 and mail', 'Orders #1 and mail', 0],
])
  test('box ' + heading + ' is called ' + (label || 'nothing'), () => {
    const parsed = read('box ' + heading + '\nparticipant A\nend')
    assert.deepEqual(parsed.groups.map((group) => [group.id, group.label]), [[id, label]])
    assert.equal(parsed.warnings.length, warnings)
  })

test('a participant declared twice in a box is in it once', () => {
  assert.deepEqual(read('box Shop\nparticipant A\nactor A as Ann\nend').groups[0].nodes, ['A'])
})

test('a second destroy needs a message of its own', () => {
  const body = 'A->>B: Hi\ndestroy B\nA-xB: Bye\ndestroy A'
  assert.deepEqual(problem(body), ['E_REFERENCE', 5, 'A'])
})

test('entity codes in a menu are decoded before its address is checked', () => {
  const { sequence, warnings } = read(
    'link A: Doc #35;1 @ /guide#35;pay\nlink A: Bad @ java#115;cript:alert(1)',
  )
  assert.deepEqual(sequence.links, [{ part: 'A', label: 'Doc #1', href: '/guide#pay' }])
  assert.deepEqual(warnings.map(({ range }) => range.line), [3])
})

for (const menu of ['link A: /guide', 'link A: @ /guide', 'links A: {"":"/guide"}', 'links A: /guide'])
  test(menu + ' has no name to list, so it gives a warning', () => {
    const { sequence, warnings } = read(menu)
    assert.deepEqual(sequence, { items: [] })
    assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 2]])
  })

test('renaming a participant changes the block, note and bar that name it', () => {
  const markdown = (shop) =>
    '```mermaid\n' + header + '%%@relay 1\nbox Team\nparticipant ' + shop + '\nend\nopt Sold\n' +
    'bank->>+' + shop + ': Paid\nNote over ' + shop + ': Sold\ndeactivate ' + shop + '\nend\n```\n'
  const document = value(compileDocument(markdown('shop')))
  const renamed = renamePart(document, { root: 0, view: 'diagram', id: 'shop' }, 'store')
  assert.equal(value(renamed).markdown, markdown('store'))
})

test('a destroy that no message carries out is an error at its name, even before another destroy', () => {
  assert.deepEqual(problem('participant Z\ndestroy Z\ndestroy A\nA->>B: Bye'), ['E_REFERENCE', 3, 'Z'])
  assert.equal(read('A->>B: Hi\ndestroy A\ndestroy B\nA->>B: Bye').sequence.items.length, 4)
})

test('participants of one box stand together, where its first one is', () => {
  const { nodes, groups } = read('A->>B: Hi\nB->>D: Go\nbox Shop\nparticipant A as Agent\nparticipant C\nend')
  assert.deepEqual(nodes.map(({ id }) => id), ['A', 'C', 'B', 'D'])
  assert.deepEqual(groups[0].nodes, ['A', 'C'])
})
