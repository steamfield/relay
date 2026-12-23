/** Cases where drawing the prepared colors takes a different path from a plain part. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { compile } from 'relay-diagrams'
import { renderSvg } from 'relay-diagrams/render'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'

test('a note shows its own fill, folded outline and name', async () => {
  const view = value(await compile('flowchart LR\na -.- n@{ shape: note, label: "Keep a year" }'))
  const note = structuredClone(view)
  const shade = color => ({ light: color, dark: color })
  note.nodes[1].paint = { fill: shade('#800000'), line: shade('#445566'), text: shade('#ffffff') }
  const svg = value(renderSvg(note))
  assert.match(svg, /<path [^>]*fill="#800000"/)
  assert.equal(svg.match(/stroke="#445566"/g)?.length, 2)
  assert.match(svg, /<text [^>]*fill="#ffffff"[^>]*>Keep a year<\/text>/)
})

test('repainting a malformed style table returns a payload error', () => {
  const output = renderSvg({ ...scene, styles: {} }, { colors: {} })
  assert.equal(output.ok, false)
  assert.deepEqual(output.diagnostics.map(d => d.code), ['E_PAYLOAD'])
})
