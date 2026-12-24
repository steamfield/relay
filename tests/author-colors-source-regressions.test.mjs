/** Cases where Mermaid's statement ranges and the written values differ. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

test('a semicolon after a hex value stays outside the color and its range', () => {
  const source = 'graph LR\na:::hot\nclassDef hot fill:#abc;'
  const { fill } = value(parse(source)).styles.parts.get('a')
  assert.deepEqual([fill.color, source.slice(fill.range.start, fill.range.end)], ['#abc', '#abc'])
})

test('a named swatch replaces the default fill until a style supplies another one', () => {
  const source = 'graph LR\na:::green --> b:::red\nstyle b fill:gold\nclassDef default fill:blue,stroke:navy'
  const { parts } = value(parse(source)).styles
  const colors = [...parts.values()].map(({ swatch, fill, line }) => [swatch?.name, fill?.color, line.color])
  assert.deepEqual(colors, [['green', 'blue', 'navy'], [undefined, 'gold', 'navy']])
})

test('two boxes with the same label keep their own colors after they get numbers', () => {
  const source = 'sequenceDiagram\nbox red Team\nparticipant A\nend\nbox blue Team\nparticipant B\nend'
  const { styles } = value(parse(source))
  assert.deepEqual([...styles.groups].map(([id, paint]) => [id, paint.fill.color]),
    [['box-1', 'red'], ['box-2', 'blue']])
})

test('a sequence menu skips a network path and keeps a path on this site', () => {
  const source = 'sequenceDiagram\nlink A: Other @ //example.org\nlink A: Help @ /guide'
  const { sequence, warnings } = value(parse(source))
  assert.deepEqual(sequence.links, [{ part: 'A', label: 'Help', href: '/guide' }])
  assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [['W_IGNORED', 2]])
})

for (const address of ['javascript#colon;go', '/#sol;example.org', 'java&#115cript:go', 'https:']) {
  test('a click refuses ' + address + ' at the address', () => {
    const source = 'graph LR\na\nclick a "' + address + '"'
    const parsed = parse(source)
    assert.equal(parsed.ok, false)
    assert.deepEqual(parsed.diagnostics.map(({ code, range }) => [code, source.slice(range.start, range.end)]),
      [['E_UNSUPPORTED', address]])
  })
}

test('the 25th legend entry fails at its name before publication', () => {
  const entries = Array.from({ length: 25 }, (_, i) => 'color' + i)
  const source = ['graph LR', 'a', 'classDef ' + entries.join(',') + ' fill:navy', '%%@relay 1',
    ...entries.map((name) => '%%@legend ' + name + ' "Waiting"')].join('\n')
  const parsed = parse(source)
  assert.equal(parsed.ok, false)
  assert.deepEqual(parsed.diagnostics.map(({ code, range }) => [code, range.line, source.slice(range.start, range.end)]),
    [['E_LIMIT', 29, 'color24']])
})

test('the second length of a dash pattern is part of the same ignored property', () => {
  const source = 'graph LR\na --> b\nlinkStyle 0 stroke-dasharray:9,5,stroke:navy'
  const { styles, warnings } = value(parse(source))
  assert.equal(styles.links.get('a>b').line.color, 'navy')
  assert.deepEqual(warnings.map(({ range }) => source.slice(range.start, range.end)), ['stroke-dasharray'])
})

test('a class name before shape data has its own range', () => {
  const source = 'graph LR\na:::red@{ shape: docs }'
  const { range } = value(parse(source)).styles.parts.get('a').swatch
  assert.equal(source.slice(range.start, range.end), 'red')
})

test('a part keeps the default color when nobody defines its class', async () => {
  const { nodes } = value(await compile('graph LR\na:::missing --> b\nclassDef default fill:ivory'))
  assert.deepEqual(nodes.map(({ paint }) => paint.fill.light), ['#fffff0', '#fffff0'])
})

test('a renamed part keeps its colors and its web link, and a part that is spelled like one keeps its own', () => {
  const body = (id) =>
    `flowchart LR\n${id}[Pay] --> aa:::red\nclass aa,${id} green\nstyle ${id} stroke:navy\nclick aa,${id} "/a"\nstyle gone fill:red`
  const document = value(compileDocument('```mermaid\n' + body('a') + '\n```'))
  const { markdown } = value(renamePart(document, { root: 0, view: 'diagram', id: 'a' }, 'card'))
  assert.equal(markdown, '```mermaid\n' + body('card') + '\n```')
})

test('a rect without a color, or with one Mermaid takes for a comment, still draws', () => {
  const read = (rect) => value(parse(`sequenceDiagram\n${rect}\na->>b: Pay\nend`))
  assert.deepEqual(read('rect').warnings, [])
  for (const [line, lost] of [['rect #ff0000', '#ff0000'], ['box #abc Shop\nparticipant c', '#abc']]) {
    const { warnings } = value(parse(`sequenceDiagram\n${line}\nend\na->>b: Pay`))
    assert.deepEqual(warnings.map(({ code, range }) => [code, range.line, range.endColumn - range.column]), [
      ['W_IGNORED', 2, lost.length],
    ])
  }
})
