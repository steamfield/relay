/** Cases where Mermaid's statement ranges and the written values differ. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'relay-diagrams/source'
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
  assert.deepEqual(colors, [['green', undefined, 'navy'], [undefined, 'gold', 'navy']])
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
