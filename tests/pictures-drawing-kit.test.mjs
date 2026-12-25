/** Shared marks that have no pie equivalent yet, checked through the marked drawing reader. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawingOf, words } from '../dist/picture/drawing/elements.js'
import { key } from '../dist/picture/drawing/key.js'
import { wrapped } from '../dist/picture/drawing/measure.js'
import { rounded } from '../dist/picture/drawing/path.js'
import { arrowhead, dot, plate, section, sectionHead, track, wordsOnPlate } from '../dist/picture/drawing/print.js'
import { rolesOf } from '../dist/picture/drawing/roles.js'
import { parseMarked } from '../dist/picture/svg.js'
import { paintedPieScene } from './pictures-fixtures.mjs'

const read = body => parseMarked(drawingOf(300, 200, body).svg, 2).children
const area = { x: 4, y: 4, width: 120, height: 32 }

test('a dark plate shows its color at the edge and reverses its words', () => {
  const role = rolesOf(paintedPieScene.picture)('pie1')
  const label = words(['<東京 & "雨">'], 13, 25, { color: wordsOnPlate(role.fill, 'dark') })
  const marks = read(plate(area, role.fill, 'dark') + label)
  assert.deepEqual(marks.map(mark => mark.attributes.fill), ['face', 'own0', 'plate', 'onPlate'])
  assert.equal(marks[1].attributes.transform, 'translate(5,5)')
  assert.equal(marks[2].attributes.stroke, 'plateStroke')
  assert.deepEqual(marks[3].children, ['<東京 & "雨">'])
})

test('a short elbow gives half its shortest leg to each curve', () => {
  const path = rounded([[0, 0], [40, 0], [40, 10], [80, 10]], 12)
  const [band, line, tip] = read(track(path, 'fill2') + arrowhead(80, 10, 'right'))
  assert.equal(line.attributes.d, 'M0,0L35,0Q40,0 40,5L40,5Q40,10 45,10L80,10')
  assert.equal(band.attributes.d, line.attributes.d)
  assert.equal(band.attributes.transform, 'translate(3,3)')
  assert.deepEqual([band.attributes['stroke-width'], line.attributes['stroke-width']], ['6', '2'])
  assert.equal(tip.attributes.fill, 'stroke')
})

test('a section uses the ground of its author’s color and keeps the outline', () => {
  const { ground, outline } = section(area, 'own0', ['Sales'])
  const marks = read(ground + outline)
  assert.equal(marks[0].attributes.fill, 'ground-own0')
  assert.equal(marks[1].attributes.stroke, 'stroke')
  assert.deepEqual(marks[2].children, ['Sales'])
})

test('a section keeps every line of its name above what is in it', () => {
  const lines = read(section(area, 'fill1', ['Before the', 'first shop']).outline).filter(mark => mark.name === 'text')
  assert.deepEqual(lines.map(line => line.children[0]), ['Before the', 'first shop'])
  assert.ok(Number(lines[1].attributes.y) > Number(lines[0].attributes.y) + 14)
  assert.ok(area.y + sectionHead(2) > Number(lines[1].attributes.y))
  assert.equal(sectionHead(0), 0)
})

test('a narrow key starts another row with its sample and an empty key takes no space', () => {
  const sample = dot(15, 10, 6, 'fill3')
  const entries = ['First', 'Next'].map(words => ({ sample, words }))
  const { markup, height } = key(entries, 4, 8, 110)
  const rows = read(markup)
  assert.deepEqual(rows.map(row => row.attributes.transform), ['translate(4,8)', 'translate(4,40)'])
  assert.equal(rows[0].children[1].attributes.transform, 'translate(3,3)')
  assert.equal(height, 52)
  assert.deepEqual(key([], 4, 8, 110), { markup: '', height: 0 })
})

test('wrapping respects blank lines and keeps a grapheme together', () => {
  assert.deepEqual(wrapped('東京\n\né', 16, 13), ['東', '京', '', 'é'])
})
