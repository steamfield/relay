/** Needs both 4a (the team's swatches) and 4b (painting with them). */
import assert from 'node:assert/strict'
import test from 'node:test'
import { renderSheet } from '@steamfield/relay/author'
import { decodeScene } from '@steamfield/relay/payload'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'

const range = { start: 31, end: 37, line: 2, column: 19 }
const outage = { light: '#ffbbaa', dark: '#803939' }
const colors = { swatches: { outage } }

function named(name) {
  const color = { swatch: { name, range: { ...range, end: range.start + name.length } } }
  const styles = {
    parts: new Map([['shop', color]]),
    groups: new Map(), links: new Map(), grounds: new Map(), legend: [],
  }
  return { ...structuredClone(scene), styles }
}

test('the player gets both colors of a team swatch without needing its name', () => {
  const html = value(renderFigure(named('outage'), { instanceId: 'shop', colors }))
  const wire = html.match(/<script[^>]*data-relay-scene[^>]*>(.*?)<\/script>/s)[1]
  assert.doesNotMatch(wire, /outage/)
  assert.deepEqual(value(decodeScene(wire)).nodes[0].paint.fill, { light: '#ffbbaa', dark: '#803939' })
})

test('a team can replace Relay’s red for just its own drawings', () => {
  const s = named('red')
  const own = { swatches: { red: outage } }
  assert.match(value(renderSvg(s, { colors: own })), /fill="#ffbbaa"/)
  assert.match(value(renderSvg(s, { colors: {} })), /fill="#f4a6a0"/)
})

test('a sheet with another team’s colors resolves the original swatch name again', () => {
  const s = named('outage')
  s.nodes[0].paint = { fill: outage }
  const view = { scene: s, range, fence: range, id: 'shop', fit: { kind: 'fits' }, notes: [] }
  const roots = [{ id: 'root', path: s.path, html: '', views: [view] }]
  const other = { swatches: { outage: { light: '#aabbcc', dark: '#234567' } } }
  const sheet = value(renderSheet(roots, { theme: 'dark', colors: other }))
  assert.match(sheet.pictures[0].html, /fill="#234567"/)
  assert.doesNotMatch(sheet.pictures[0].html, /fill="#803939"/)
  assert.match(value(renderSheet(roots, { theme: 'dark' })).pictures[0].html, /fill="#803939"/)
})

test('the author’s legend row takes the same team swatch as the part', () => {
  const s = named('outage')
  s.styles.legend.push({ label: 'Down right now', color: s.styles.parts.get('shop') })
  const svg = value(renderSvg(s, { colors, theme: 'dark' }))
  const [drawing, key] = svg.split('data-legend')
  assert.match(drawing, /fill="#803939"/)
  assert.match(key, /fill="#803939"/)
  assert.match(key, /Down right now/)
})
