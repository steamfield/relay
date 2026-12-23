/** A team sets a few colors, and Relay works out the rest and says which pairs are hard to read. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finish } from '../dist/color/roles.js'
import { value } from './fixtures.mjs'
import { dark, light, plates } from './palettes.mjs'

/** The tokens whose color differs from Relay's, in one mode. */
const changed = (palette, mode) =>
  Object.keys(light)
    .filter((token) => palette[mode][token] !== { light, dark }[mode][token])
    .sort()
const refusal = (colors) => {
  const { ok, diagnostics } = finish(colors)
  assert.equal(ok, false)
  return [diagnostics[0].code, diagnostics[0].message]
}
/** WCAG's own formula, so a mistake in Relay's can't hide here. */
function ratio(a, b) {
  const [high, low] = [a, b]
    .map((color) => {
      const [r, g, b] = [1, 3, 5]
        .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    })
    .sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

test('nothing set is Relay’s own palette, which passes every check', () => {
  for (const colors of [{}, { light: {}, dark: {} }]) {
    const { palette, warnings } = value(finish(colors))
    assert.deepEqual([palette, warnings], [{ light, dark }, []])
  }
  const own = (palette) =>
    Object.fromEntries(
      ['paper', 'ink', 'line', 'action', 'store', 'later', 'gateway', 'waiting', 'done', 'failed'].map((role) => [role, palette[role]]),
    )
  assert.deepEqual(value(finish({ light: own(light), dark: own(dark) })).warnings, [])
})

test('every way of writing a color gives the same one', () => {
  const store = (written) => value(finish({ light: { store: written }, dark: { store: '#123456' } })).palette.light.store
  for (const written of ['#fa8072', '#FA8072', 'salmon', 'Salmon', 'rgb(250, 128, 114)', 'rgb(250 128 114)', 'rgba(250,128,114,1)', 'rgb(98.04% 50.2% 44.71%)', 'hsl(6.18, 93.15%, 71.37%)', 'hsl(6.18deg 93.15% 71.37% / 100%)', ' #fa8072 '])
    assert.equal(store(written), '#fa8072', written)
  assert.equal(store('#f80'), '#ff8800')
})

test('a see-through color is laid over the page of its own mode', () => {
  const { palette } = value(
    finish({ light: { store: 'rgba(255, 0, 0, 0.5)', later: '#ff000080', gateway: 'transparent' }, dark: { paper: '#000', store: '#f008' } }),
  )
  assert.deepEqual([palette.light.store, palette.light.later, palette.light.gateway], ['#ff8080', '#ff7f7f', '#ffffff'])
  assert.equal(palette.dark.store, '#880000')
})

test('a role changes only itself and what follows from it', () => {
  const set = (role, color) => changed(value(finish({ light: { [role]: color }, dark: { [role]: color } })).palette, 'light')
  assert.deepEqual(set('store', '#ffd6a5'), ['store', 'storeGround'])
  assert.deepEqual(set('done', '#0b5d1e'), ['done', 'plateDone'])
  assert.deepEqual(set('failed', '#8a1c1c'), ['failed', 'plateFailed'])
  const later = set('later', '#c8e6a0')
  for (const token of ['later', 'laterGround', 'laterLine']) assert.ok(later.includes(token), token)
  for (const token of ['store', 'ink', 'paper', 'action', 'gateway']) assert.ok(!later.includes(token), token)
})

test('faces and quiet fills follow the page, and plates follow the ink', () => {
  const { palette } = value(finish({ light: { paper: '#fff4e0', ink: '#3b1f00' }, dark: { paper: '#1a1030', ink: '#f3eaff' } }))
  assert.equal(palette.light.face, '#fff4e0')
  assert.equal(palette.light.plate, '#3b1f00')
  assert.equal(palette.light.onPlate, '#fff4e0')
  for (const token of ['tint', 'outside', 'muted', 'heading']) assert.notEqual(palette.light[token], light[token], token)
  for (const token of plates) assert.equal(palette.dark[token], palette.light[token], token)
})

test('derived colors can be read where they are used', () => {
  const { palette } = value(
    finish({
      light: { later: '#ffe08a', waiting: '#ffef9e', action: '#7a3cff', store: '#102a43' },
      dark: { later: '#40300a', waiting: '#ffef9e', action: '#b79aff', store: '#f0f4f8' },
    }),
  )
  for (const mode of ['light', 'dark']) {
    const p = palette[mode]
    for (const [text, on, least] of [
      ['laterLine', 'paper', 4.5],
      ['attention', 'paper', 4.5],
      ['storeInk', 'store', 4.5],
      ['storeMuted', 'store', 4.5],
      ['storeAction', 'store', 4.5],
      ['laterInk', 'later', 4.5],
      ['laterMuted', 'later', 4.5],
      ['laterAction', 'later', 4.5],
      ['onPlate', 'plate', 4.5],
      ['plateMuted', 'plate', 4.5],
      ['plateAction', 'plate', 4.5],
      ['plateDone', 'row', 4.5],
      ['plateFailed', 'row', 4.5],
      ['plateWaiting', 'row', 4.5],
      ['onWaiting', 'waiting', 4.5],
      ['waitingMuted', 'waiting', 4.5],
    ])
      assert.ok(ratio(p[text], p[on]) >= least, `${mode}: ${text} ${p[text]} on ${on} ${p[on]} is ${ratio(p[text], p[on]).toFixed(2)}`)
  }
})

test('a dark waiting color can still be read on a status board', () => {
  const p = value(finish({ light: { waiting: '#5c3a00' }, dark: { waiting: '#5c3a00' } })).palette.light
  for (const on of ['plate', 'row']) assert.ok(ratio(p.plateWaiting, p[on]) >= 4.5, on)
  assert.equal(p.waiting, '#5c3a00')
})

test('a second waiting color for dark mode is reported, because the parts use the light one', () => {
  const { palette, warnings } = value(finish({ light: { waiting: '#ffd166' }, dark: { waiting: '#aa7700' } }))
  assert.equal(palette.dark.waiting, '#ffd166')
  assert.deepEqual(warnings.map(({ code }) => code), ['W_COLORS'])
  for (const part of ['waiting', '#ffd166', '#aa7700']) assert.ok(warnings[0].message.includes(part), part)
})

test('a pair that is hard to read is used anyway, with one warning that has the numbers', () => {
  const { palette, warnings } = value(finish({ light: { ink: '#999999' }, dark: { ink: '#edf3f0' } }))
  assert.equal(palette.light.ink, '#999999')
  assert.deepEqual(warnings.map(({ code, severity }) => [code, severity]), [['W_CONTRAST', 'warning']])
  for (const part of ['ink', 'paper', '#999999', '#ffffff', '2.8', 'light']) assert.ok(warnings[0].message.includes(part), part)
  const line = value(finish({ light: { line: '#bbbbbb' }, dark: { line: '#96a8a1' } })).warnings
  assert.equal(line.length, 1)
  assert.match(line[0].message + line[0].repair, /\b3\b/)
})

test('setting one mode leaves the other alone and says once which roles it misses', () => {
  const { palette, warnings } = value(finish({ light: { store: '#ffd6a5', action: '#7a3cff' } }))
  assert.deepEqual(changed(palette, 'dark'), [])
  assert.deepEqual(warnings.map(({ code }) => code), ['W_COLORS'])
  for (const part of ['dark', 'store', 'action']) assert.ok(warnings[0].message.includes(part), part)
})

test('anything that is not a color is refused, with the role and the value', () => {
  for (const written of ['url(https://example.com/x)', 'var(--brand)', 'currentColor', 'calc(1 + 1)', '', '#12', '#ggg', 'rgb(1, 2)', 'rgb(NaN 0 0)', 'constructor']) {
    const [code, message] = refusal({ light: { store: written } })
    assert.equal(code, 'E_INPUT', written)
    assert.ok(message.includes('store') && message.includes(written), message)
  }
  for (const written of [7, null, {}, ['#fff']]) assert.equal(refusal({ light: { store: written } })[0], 'E_INPUT')
  const started = performance.now()
  const [code, message] = refusal({ light: { store: 'rgb(' + ' '.repeat(100_000) } })
  assert.equal(code, 'E_INPUT')
  assert.ok(message.length < 300, 'the whole value is in the message')
  assert.ok(performance.now() - started < 200)
  assert.match(refusal({ light: { paper: 'rgba(255, 255, 255, 0.5)' } })[1], /paper/)
})

test('an unknown role or mode is refused by name', () => {
  assert.match(refusal({ light: { accent: '#fff' } })[1], /accent/)
  assert.match(refusal({ swatches: {} })[1], /swatches/)
  assert.equal(refusal({ light: JSON.parse('{"__proto__": "#fff"}') })[0], 'E_INPUT')
  for (const colors of [null, [], 'red', { light: null }, { light: [] }]) assert.equal(refusal(colors)[0], 'E_INPUT')
  const throwing = Object.defineProperty({}, 'store', { enumerable: true, get: () => { throw new Error('no') } })
  assert.equal(refusal({ light: throwing })[0], 'E_INPUT')
})
