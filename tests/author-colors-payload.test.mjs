/** Only finished colors and safe destinations may reach the player. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeScene, encodeScene, validateScene } from '@steamfield/relay/payload'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'
import { scene as conversation } from './sequence-fixtures.mjs'

const fill = { light: '#f4a6a0', dark: '#8c3a35' }
const line = { light: '#333333', dark: '#96a8a1' }
const text = { light: '#121816', dark: '#ffffff' }

function roundTrip(input) {
  assert.deepEqual(value(validateScene(input)), input)
  const encoded = value(encodeScene(input))
  assert.equal(JSON.parse(encoded).version, 1)
  assert.deepEqual(value(decodeScene(encoded)), input)
}

function refused(result, location) {
  assert.equal(result.ok, false, location)
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['E_PAYLOAD', location],
  ])
}

// Check the data as a caller supplies it and as a reader might receive it after publication.
function tamper(original, change, location) {
  const wire = JSON.parse(value(encodeScene(original)))
  const input = structuredClone(original)
  change(input)
  change(wire)
  refused(validateScene(input), location)
  refused(encodeScene(input), location)
  refused(decodeScene(JSON.stringify(wire)), location)
}

test('version 1 carries both modes on parts, groups and links, with unset properties absent', () => {
  const input = structuredClone(scene)
  input.nodes[0].paint = { fill, line, text }
  input.groups[0].paint = { fill, line }
  input.edges[1].paint = { line }
  roundTrip(input)
})

function ground() {
  const input = structuredClone(conversation)
  input.sequence.items = [{ type: 'ground', key: 'item-1', color: fill, items: input.sequence.items }]
  for (const { width, height, sequence } of Object.values(input.layouts))
    sequence.grounds = [{ id: 'item-1', x: 4, y: 64, w: width - 8, h: height - 68 }]
  return input
}

test('a sequence background publishes a shade on the ground itself', () => {
  roundTrip(ground())
})

test('a sequence cannot smuggle CSS into a nested background color', () => {
  tamper(ground(), (s) => {
    s.sequence.items[0].color.dark = 'var(--ground)'
  }, '$.sequence.items[0].color.dark')
})

function painted() {
  const input = structuredClone(scene)
  input.nodes[0].paint = { fill, line, text }
  return input
}

for (const [property, mode, invalid] of [
  ['fill', 'light', 'red;background:url(x)'],
  ['fill', 'dark', 'url(https://example.org/x)'],
  ['line', 'light', 'var(--stroke)'],
  ['line', 'dark', '#abc'],
  ['text', 'light', '#ff000080'],
  ['text', 'dark', 'red'],
  ['fill', 'light', 'abcdef'],
  ['text', 'dark', '#gggggg'],
  ['line', 'light', 123456],
]) {
  test(`published ${property} refuses ${invalid} in ${mode} mode`, () => {
    tamper(painted(), (s) => {
      s.nodes[0].paint[property][mode] = invalid
    }, `$.nodes[0].paint.${property}.${mode}`)
  })
}

test('a shade needs both modes, even on a page first shown in light mode', () => {
  tamper(painted(), (s) => {
    delete s.nodes[0].paint.fill.dark
  }, '$.nodes[0].paint.fill.dark')
})

test('paint cannot carry the name of a swatch', () => {
  tamper(painted(), (s) => {
    s.nodes[0].paint.swatch = 'broken'
  }, '$.nodes[0].paint')
})

test('a shade cannot carry a third mode', () => {
  tamper(painted(), (s) => {
    s.nodes[0].paint.text.auto = '#aaaaaa'
  }, '$.nodes[0].paint.text')
})

for (const [collection, property] of [['groups', 'fill'], ['edges', 'line']]) {
  test(collection + ' enforce the same hex rule as parts', () => {
    const input = structuredClone(scene)
    input[collection][0].paint = { [property]: line }
    tamper(input, (s) => {
      s[collection][0].paint[property].dark = '#123456;stroke:red'
    }, `$.${collection}[0].paint.${property}.dark`)
  })
}

test('a caller cannot render a tampered fill directly as SVG or HTML', () => {
  const input = painted()
  input.nodes[0].paint.fill = { ...fill, light: 'red;background:url(x)' }
  refused(renderSvg(input), '$.nodes[0].paint.fill.light')
  refused(renderFigure(input, { instanceId: 'shop' }), '$.nodes[0].paint.fill.light')
})

test('the written styles of a prepared scene are never legal published data', () => {
  tamper(scene, (s) => {
    const swatch = { name: 'red', range: { start: 15, end: 18, line: 2, column: 3 } }
    s.styles = {
      parts: new Map([['shop', { swatch }]]),
      groups: new Map(), links: new Map(), grounds: new Map(), legend: [],
    }
  }, '$')
})

function key(count) {
  const legend = Array.from({ length: count }, (_, i) => ({ label: 'Here ' + i, paint: { fill } }))
  return { ...scene, legend }
}

test('the legend preserves 24 entries in order and labels of 60 characters', () => {
  const input = key(24)
  input.legend[0].label = 'a'.repeat(60)
  roundTrip(input)
})

test('the 25th legend entry is refused', () => {
  tamper(key(24), (s) => {
    s.legend.push({ label: 'One more', paint: { fill } })
  }, '$.legend')
})

test('legend labels have the same 60 character limit as their source', () => {
  tamper(key(1), (s) => {
    s.legend[0].label = 'a'.repeat(61)
  }, '$.legend[0].label')
})

test('a legend entry checks its own paint even if no part uses it', () => {
  tamper(key(1), (s) => {
    s.legend[0].paint.fill.light = 'red;background:url(x)'
  }, '$.legend[0].paint.fill.light')
})

function linked(href) {
  const input = structuredClone(scene)
  input.nodes[0].href = href
  return input
}

for (const href of [
  'http://example.org/',
  'https://example.org/orders?a=1&b=2',
  'mailto:shop@example.org',
  '../help#orders',
  '/payments',
]) {
  test('the address on a part survives publication as written, ' + href, () => {
    roundTrip(linked(href))
  })
}

for (const href of [
  'JaVaScRiPt:alert(1)',
  'java\tscript:alert(1)',
  'java&#x73;cript:alert(1)',
  'javascript&colon;alert(1)',
  'data:text/html,hello',
  '//evil.example',
  '\\\\evil.example',
  'https://[broken',
]) {
  test('a published part refuses ' + JSON.stringify(href), () => {
    tamper(linked('/orders'), (s) => {
      s.nodes[0].href = href
    }, '$.nodes[0].href')
  })
}
