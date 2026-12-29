/** Putting a diagram inside a part, with a starter to type over. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addInside } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const shop = fence('flowchart LR', 'web[Website] --> api[Orders API]', 'api -->|Save| db[(Orders)]', 'log[Audit]', '%%@relay 1', '%%@view shop "Shop"')
const compiled = (markdown) => value(compileDocument(markdown, { mode: 'warn' }))
const add = (markdown, id, inside, { root = 0, view = 'shop' } = {}) => addInside(compiled(markdown), { root, view, id }, inside)
const inner = (markdown, root = 0) => compiled(markdown).roots[root].views.at(-1)
const errors = (markdown) => compiled(markdown).diagnostics.filter(({ code }) => code.startsWith('E_'))

for (const [type, words] of [
  ['flowchart', 'New part'], ['sequence', 'What happens first?'], ['state', 'New state'], ['er', 'New table'], ['class', 'New class'],
])
  test(`a ${type} starts with words to type over, and draws`, () => {
    const { markdown, view, select, edits } = value(add(shop, 'api', { type }))
    assert.equal(view, 'shop.api')
    assert.equal(markdown.slice(select.start, select.end), words)
    assert.deepEqual(errors(markdown), [])
    const drawn = inner(markdown)
    assert.equal(drawn.path, 'shop.api')
    assert.equal(drawn.type ?? 'flowchart', type)
    assert.ok(markdown.startsWith(shop + '\n```mermaid\n'))
    assert.equal(edits.length, 1)
  })

test('the linked parts are the neighbors, by ID only and in source order', () => {
  for (const type of ['flowchart', 'sequence']) {
    const { markdown } = value(add(shop, 'api', { type }))
    const neighbors = inner(markdown).nodes.filter(({ outside }) => outside)
    assert.deepEqual(neighbors.map(({ id, label }) => [id, label]).sort(), [['db', 'Orders'], ['web', 'Website']])
    const added = markdown.slice(shop.length)
    assert.doesNotMatch(added, /Website|Orders/)
    assert.ok(added.indexOf('web') < added.indexOf('db'))
  }
})

test('chosen neighbors replace the linked ones, and none is a choice too', () => {
  const chosen = value(add(shop, 'api', { type: 'flowchart', neighbors: ['db'] }))
  assert.deepEqual(inner(chosen.markdown).nodes.filter(({ outside }) => outside).map(({ id }) => id), ['db'])
  const none = value(add(shop, 'api', { type: 'sequence', neighbors: [] }))
  assert.deepEqual(errors(none.markdown), [])
  assert.deepEqual(inner(none.markdown).nodes.filter(({ outside }) => outside), [])
})

test('the starter part takes an ID nothing around it has', () => {
  const source = shop.replace('web[Website]', 'part[Website]')
  const { markdown } = value(add(source, 'api', { type: 'flowchart' }))
  assert.deepEqual(errors(markdown), [])
  assert.ok(inner(markdown).nodes.some(({ id, label }) => id === 'part2' && label === 'New part'))
})

test('a new diagram goes right after its parent, before prose and other views', () => {
  const pay = fence('flowchart LR', 'card[Card]', '%%@relay 1', '%%@view shop.db')
  const source = shop + '\n' + pay + '\nMore text.\n'
  const { markdown } = value(add(source, 'api', { type: 'state' }))
  assert.deepEqual(compiled(markdown).roots[0].views.map(({ path }) => path), ['shop', 'shop.api', 'shop.db'])
  assert.ok(markdown.endsWith('\n' + pay + '\nMore text.\n'))
})

test('a diagram without a name gets one from its title, and never one in use', () => {
  const plain = fence('---', 'title: Online Shop', '---', 'flowchart LR', 'web --> api')
  const { markdown, view } = value(add(plain, 'api', { type: 'flowchart' }, { view: 'diagram' }))
  assert.equal(view, 'online-shop.api')
  assert.deepEqual(errors(markdown), [])
  const taken = fence('flowchart LR', 'a', '%%@relay 1', '%%@view system "System"') + '\nText.\n\n' + fence('flowchart LR', 'web --> api')
  const other = value(add(taken, 'api', { type: 'flowchart' }, { root: 1, view: 'diagram' }))
  assert.equal(other.view, 'system2.api')
})

test('Windows lines stay Windows lines', () => {
  const { markdown, select } = value(add(shop.replaceAll('\n', '\r\n'), 'api', { type: 'sequence' }))
  assert.doesNotMatch(markdown, /[^\r]\n/)
  assert.equal(markdown.slice(select.start, select.end), 'What happens first?')
})

for (const [what, markdown, id, inside, code] of [
  ['a part that isn’t there', shop, 'nope', { type: 'flowchart' }, 'E_REFERENCE'],
  ['a part with a diagram', shop + '\n' + fence('flowchart LR', 'x', '%%@relay 1', '%%@view shop.api'), 'api', { type: 'state' }, 'E_CONFLICT'],
  ['neighbors of a state diagram', shop, 'api', { type: 'state', neighbors: ['web'] }, 'E_INPUT'],
  ['a neighbor that isn’t there', shop, 'api', { type: 'flowchart', neighbors: ['nope'] }, 'E_REFERENCE'],
  ['another type', shop, 'api', { type: 'pie' }, 'E_INPUT'],
  ['a diagram in a quote', shop.replace(/^(?=.)/gm, '> '), 'api', { type: 'flowchart' }, 'E_UNSUPPORTED'],
])
  test(`${what} is refused without text`, () => {
    const result = add(markdown, id, inside)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, code)
    assert.ok(result.diagnostics[0].repair)
  })

test('a sequence keeps keyword neighbors and starts with the first usable sender', () => {
  for (const id of ['note', 'loop', 'actor', 'participant', 'create', 'over', 'opt', 'box', 'autonumber']) {
    const { markdown } = value(add(shop.replace('web[Website]', id), 'api', { type: 'sequence' }))
    const view = inner(markdown)
    assert.deepEqual(view.nodes.map((node) => node.id), [id, 'db', 'part'])
    assert.equal(view.edges[0].from, 'db')
  }
})

test('the starter sends to itself when no neighbor can start a message', () => {
  const source = shop.replace('web[Website]', 'note')
  const { markdown } = value(add(source, 'api', { type: 'sequence', neighbors: ['note'] }))
  assert.equal(inner(markdown).edges[0].from, 'part')
})

test('a refusal identifies the missing part or neighbor', () => {
  assert.equal(add(shop, 'nope', { type: 'state' }).diagnostics[0].message, 'There is no part nope in shop.')
  assert.match(add(shop, 'api', { type: 'sequence', neighbors: ['log'] }).diagnostics[0].message, /log/)
})

test('an error in the diagram is what the refusal says', () => {
  const broken = fence('flowchart LR', 'a --> b', 'c -->', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics: [problem] } = add(broken, 'b', { type: 'state' })
  assert.deepEqual([problem.code, problem.range.line], ['E_SYNTAX', 4])
})
