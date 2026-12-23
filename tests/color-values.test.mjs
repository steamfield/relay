/** Color options as a team writes them and the finished tokens a drawing receives. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finish } from '../dist/color/roles.js'
import { value } from './fixtures.mjs'
import { light, plates } from './palettes.mjs'

test('CSS names, angle units and both alpha syntaxes give six hex digits', () => {
  const { palette } = value(finish({
    light: {
      store: 'DarkSlateGrey', later: 'rebeccapurple', gateway: 'hsla(-.5turn, 100%, 50%, 50%)',
      action: 'rgba(0% 50% 100% / 40%)', paper: '#000f', done: 'SteelBlue', failed: 'tomato',
    },
    dark: {
      store: 'hsl(400grad 100% 50%)', later: 'hsl(3.14159265rad 100% 50%)',
      gateway: 'rgb(100%, 0%, 50%)', action: '#aBcDeFff',
    },
  }))
  assert.deepEqual([palette.light.done, palette.light.failed], ['#4682b4', '#ff6347'])
  const colors = ({ store, later, gateway, action }) => [store, later, gateway, action]
  assert.deepEqual(colors(palette.light), ['#2f4f4f', '#663399', '#008080', '#003366'])
  assert.deepEqual(colors(palette.dark), ['#ff0000', '#00ffff', '#ff0080', '#abcdef'])
})

test('invalid separators, units and non-finite channels are refused by role', () => {
  for (const color of [
    'rgb(1 2, 3)', 'rgb(1,2,3 / .5)', 'rgb(1 2 3 .5)', 'rgba(1,2,3,)', 'rgb(0%,2,3)',
    'hsl(90% 50% 50%)', 'hsl(30, 50, 50)', 'hsl(1turn 50% 50% /)', 'rgb(1e999 0 0)',
    'rgb(0x10 2 3)', 'red;fill:blue', ' '.repeat(10_000) + 'red',
  ]) {
    const rejected = finish({ dark: { failed: color } })
    assert.equal(rejected.ok, false, color)
    assert.equal(rejected.diagnostics[0].code, 'E_INPUT')
    assert.match(rejected.diagnostics[0].message, /dark.*failed/)
  }
})

test('invalid fields are named without calling accessors or converting objects to strings', () => {
  let reads = 0
  const computed = { get gateway() { reads++ } }
  const object = { toString() { reads++ } }
  for (const [colors, reason] of [
    [{ light: computed }, /light.*gateway/],
    [{ light: { store: object } }, /light.*store/],
    [{ dark: { missing: '#abc' } }, /dark.*missing.*#abc/],
    [{ winter: 'snow' }, /winter.*snow/],
  ]) {
    const rejected = finish(colors)
    assert.equal(rejected.ok, false)
    assert.equal(rejected.diagnostics[0].code, 'E_INPUT')
    assert.match(rejected.diagnostics[0].message, reason)
  }
  assert.equal(reads, 0)
})

test('setting only paper recolors all three group grounds without changing their parts', () => {
  const { palette: { light: page } } = value(finish({ light: { paper: '#fff0d0' } }))
  assert.deepEqual([page.store, page.later, page.gateway], [light.store, light.later, light.gateway])
  for (const token of ['storeGround', 'laterGround', 'workGround'])
    assert.notEqual(page[token], light[token], token)
})

test('both modes use the light roles for every plate, including a waiting row', () => {
  const { palette } = value(finish({
    light: { waiting: '#070707', ink: '#000', paper: '#fff' },
    dark: { waiting: '#fff', ink: '#fafafa', paper: '#111' },
  }))
  assert.equal(palette.light.waiting, '#070707')
  assert.equal(palette.light.onWaiting, '#ffffff')
  for (const token of plates) assert.equal(palette.dark[token], palette.light[token], token)
})

test('contrast warnings use the unrounded ratio and report each weak pair in its own mode', () => {
  const { warnings } = value(finish({
    light: { ink: '#767676', action: '#777', done: '#fff', line: '#949494' },
    dark: { paper: '#000', failed: '#000', line: '#333' },
  }))
  assert.deepEqual(warnings.map(w => w.code), Array(4).fill('W_CONTRAST'))
  for (const pair of [/light.*action.*4\.5/, /light.*done.*1\.0/, /dark.*failed.*1\.0/, /dark.*line.*1\.7/])
    assert.ok(warnings.some(w => pair.test(w.message)), String(pair))
})

test('status text stays legible on both the board and its inset rows near mid-gray', () => {
  const { palette: { light: board } } = value(finish({ light: { ink: '#6a6a6a', paper: 'white' } }))
  // White text needs a background no lighter than #767676. A lighter row would require black text.
  assert.equal(board.onPlate, '#ffffff')
  assert.equal(board.plate, '#6a6a6a')
  assert.equal(board.row, '#767676')
  assert.deepEqual(
    [board.plateMuted, board.plateAction, board.plateDone, board.plateFailed],
    ['#fefefe', '#fefeff', '#fdfffe', '#fffefd'],
  )
})
