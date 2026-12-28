/** What a saved chart tells its print, and which marks reach the reader. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, prepare } from '@steamfield/relay'
import { renderFigure } from '@steamfield/relay/render'
import { relayDrawing } from '../dist/picture/draw.js'
import { parseMarked } from '../dist/picture/svg.js'
import { lookOf } from '../dist/render/look.js'
import { pictures } from '../dist/render/picture.js'
import { platesFor } from '../dist/render/plates.js'
import { sizes } from '../dist/render/prints/sizes.js'
import { value } from './fixtures.mjs'
import { drawn, near } from './look-fixtures.mjs'
import { paintedPieScene, pieScene, pieView } from './pictures-fixtures.mjs'

const root = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'
const around = inside => root + inside + '</svg>'

test('print marks allow only known layers, shapes and available colors inside the root', () => {
  const withPrint = print => around(`<rect print="${print}"/>`)
  assert.ok(parseMarked(withPrint('face:plate:own1'), 2))
  for (const print of ['', 'color:bar-up', 'glow:plate:fill1', 'face:unknown:fill1', 'face:plate:fill13',
    'face:plate:own2', 'face:plate:@fill1', 'face:plate:none', 'face:plate:fill1:ink', 'link ', 'head\n'])
    assert.equal(parseMarked(withPrint(print), 2), undefined, print)
  assert.equal(parseMarked(around('<path print="link" print="head"/>'), 2), undefined)
  assert.equal(parseMarked(around('').replace('<svg ', '<svg print="link" '), 2), undefined)
})

test('the original 256 KiB are available to the drawing, including text that resembles a mark', () => {
  const text = ' print="head"é'
  const remaining = 256 * 1024 - Buffer.byteLength(around(`<path/><text>${text}</text>`))
  const svg = around(`<path print="head"/><text>${text}${'a'.repeat(remaining)}</text>`)
  const draw = svg => relayDrawing(() => ({ svg, width: 10, height: 10 }), pieView.picture, { width: 720, mode: 'wide' })
  assert.ok(parseMarked(svg, 0))
  assert.equal(draw(svg).svg, svg)
  const larger = svg.replace('</text>', 'a</text>')
  assert.equal(parseMarked(larger, 0), undefined)
  assert.throws(() => draw(larger), { code: 'E_LIMIT' })
})

test('even with marks the reader stops at 384 KiB', () => {
  const marks = '<rect print="color:plate-dark:ground12"/>'.repeat(4500)
  const space = 384 * 1024 - around(marks + '<text></text>').length
  const body = marks + '<text>' + 'a'.repeat(space - 2)
  assert.ok(parseMarked(around(body + 'é</text>'), 0))
  assert.ok(!parseMarked(around(body + 'éa</text>'), 0))
})

test('a pie saved without marks keeps its original outlines and font', () => {
  assert.doesNotMatch(pieScene.layouts.wide.picture.svg, / print=/)
  const chart = svg => svg.slice(svg.indexOf('<g data-node="picture"'))
  const original = chart(drawn(pieScene, 'wide'))
  assert.match(original, /stroke-width="1.25"/)
  assert.equal(chart(drawn(pieScene, 'wide', { line: 'heavy', font: 'rubik' })), original)
})

const pie = value(await prepare({ ...pieView, picture: paintedPieScene.picture }, 720))
const bars = value(await compile('xychart\nx-axis [A, B, C]\nbar [-1, 0, 100]\nline [1, 2, 3]'))
const mind = value(await compile('mindmap\n  Root\n    Branch\n      Leaf'))
const time = value(await compile('timeline\n  section Sales\n  May : Orders\n  June : Returns'))
const git = value(await compile('gitGraph\ncommit type:HIGHLIGHT\nbranch dev\ncommit id:"Test" type:REVERSE\n' +
  'checkout main\ncherry-pick id:"Test" tag:"v1"\nmerge dev'))

function shapes({ children }) {
  return children.flatMap(child => child.name === 'g' ? shapes(child) : [child])
}

for (const scene of [pie, bars, mind, time, git]) {
  test(scene.picture.kind + ' gives each shape and its key the same kind and color on every layer', () => {
    for (const { picture } of Object.values(scene.layouts)) {
      const marks = shapes(parseMarked(picture.svg, scene.picture.own.length))
      const faces = [], colors = [], lines = []
      const bands = [], edges = []
      for (const { name, attributes: a } of marks) {
        if (name === 'text' || (name === 'line' && scene === bars) || a.fill === 'paper') continue
        // A cross, a ring and the hole of a tag are signs inside a shape.
        if (scene === git && (a['stroke-width'] === '1.5' || a.r === '1.6') && !a.print) continue
        assert.ok(a.print, JSON.stringify(a))
        if (a.print === 'link' || a.print === 'head') continue
        const [layer, kind, role] = a.print.split(':')
        if (a.transform?.startsWith('translate(')) assert.equal(layer, 'color')
        if (layer === 'color') assert.equal(role, kind === 'track' ? a.stroke : a.fill)
        if (kind === 'area' || kind === 'track') {
          if (layer === 'color') bands.push([kind, role])
          if (layer === 'line') edges.push([kind, role])
          continue
        }
        if (layer === 'face') faces.push([kind, role])
        if (layer === 'color') colors.push([kind, role])
        if (layer === 'line' && a['stroke-width'] === '1.25' && name !== 'polygon') lines.push([kind, role])
      }
      assert.ok(faces.length)
      if (scene === mind)
        assert.deepEqual(faces.map(([kind]) => kind), ['plate-dark', 'plate', 'plate-edge'])
      assert.deepEqual(faces, colors)
      assert.deepEqual(lines, colors)
      assert.deepEqual(edges, bands)
    }
  })
}

test('a bar keeps its direction on either side of zero and its face when its color vanishes', async () => {
  const side = value(await compile('xychart horizontal\nx-axis [A, B, C]\nbar [-1, 0, 100]'))
  for (const [scene, kind, length] of [[bars, 'bar-up', 'height'], [side, 'bar-side', 'width']]) {
    const marks = parseMarked(scene.layouts.wide.picture.svg, 0).children.slice(0, 9).map(m => m.attributes)
    for (const i of [0, 3, 6]) {
      const [face, color, line] = marks.slice(i, i + 3)
      assert.equal(face.print, 'face:' + kind + ':fill1')
      assert.equal(face[length], line[length])
      if (!i) {
        assert.ok(Number(face[length]) > 0)
        assert.equal(color[length], '0')
      }
    }
  }
})

test('a page consumes the print marks without publishing them as SVG attributes', () => {
  assert.match(time.layouts.wide.picture.svg, / print="color:area:ground1"/)
  assert.doesNotMatch(value(renderFigure(time, { instanceId: 'time' })), / print=/)
  assert.doesNotMatch(drawn(time, 'wide'), / print=/)
})

test('a heavier link scales connections and heads, and leaves axes alone', () => {
  const links = { links: 'track' }
  assert.match(drawn(mind, 'wide', links), /<path [^>]*stroke-width="3.2"/)
  assert.match(drawn(time, 'wide', links), /<line [^>]*stroke-width="3.2"/)
  assert.match(drawn(git, 'wide', links), /<path [^>]*stroke-width="3.2"[^>]*stroke-dasharray=/)
  for (const scene of [git, time])
    near(/rotate\([^)]+\) scale\(([\d.]+)\)/.exec(drawn(scene, 'wide', links))[1], sizes.links.track.head)
  const xy = drawn(bars, 'wide', links)
  assert.match(xy, /<path [^>]*stroke-width="4.1"/)
  assert.match(xy, /<line [^>]*stroke-width="1.5"/)
})

test('every outline in a chart gets heavier with the look, and signs inside a mark keep their weight', () => {
  const wide = scene => shapes(parseMarked(scene.layouts.wide.picture.svg, scene.picture.own.length))
  const kinds = new Set()
  for (const scene of [pie, bars, mind, time, git]) {
    const outlines = wide(scene).filter(({ attributes: a }) => a.print?.startsWith('line:') && a['stroke-width'] === '1.25')
    for (const { attributes } of outlines) kinds.add(attributes.print.split(':')[1])
    const weights = [...drawn(scene, 'wide', { line: 'heavy' }).matchAll(/ stroke-width="([\d.]+)"/g)].map(([, n]) => n)
    assert.ok(outlines.length)
    assert.equal(weights.filter(n => n === '2.5').length, outlines.length, scene.picture.kind)
    assert.ok(!weights.includes('1.25'), scene.picture.kind)
  }
  assert.deepEqual([...kinds].sort(), ['area', 'bar-up', 'dot', 'plate', 'plate-dark', 'plate-edge', 'sample', 'slice'])
  const signs = wide(git).filter(({ name, attributes: a }) => name !== 'text' && a['stroke-width'] === '1.5' && !a['stroke-dasharray'])
  assert.ok(signs.length >= 2)
  for (const { attributes } of signs) assert.equal(attributes.print, undefined)
})

test('a bend that two branches share stays part of the branch under it', async () => {
  const shared = value(await compile('gitGraph:\ncommit\nbranch a\ncheckout a\ncommit\ncommit\ncheckout main\ncommit\n' +
    'merge a\ncommit\ncheckout a\nmerge main'))
  const roles = Object.values(shared.layouts).flatMap(({ picture }) => {
    const lines = shapes(parseMarked(picture.svg, 0)).filter(({ attributes: a }) => a.print?.includes(':track:'))
    // A bend is a line that doesn't come right after its band.
    return lines.filter(({ attributes: a }, i) => a.print.startsWith('line:') && !lines[i - 1]?.attributes.print.startsWith('color:'))
  }).map(({ attributes }) => attributes.print)
  assert.ok(roles.length)
  for (const role of roles) assert.match(role, /^line:track:fill\d$/)
})

test('a chart uses the chosen font and outlines while an explicit slice width wins', async () => {
  const chosen = { font: 'bitter', line: 'heavy' }
  const svg = drawn(pie, 'wide', chosen)
  assert.match(svg, /<g class="face"[^>]*font-family="'Relay Bitter'/)
  assert.match(svg, /<path [^>]*stroke-width="2.5"/)
  const custom = value(await prepare({ ...pieView, picture: { ...pieView.picture, options: { pieStrokeWidth: 1.25 } } }))
  assert.match(drawn(custom, 'wide', chosen), /<path [^>]*stroke-width="1.25"/)
})

test('a print can replace the palette fills and leave the author’s color in place', () => {
  const look = lookOf(pie, 'light', { print: {} })
  const plates = platesFor(look)
  look.print = {
    ...look.print,
    layer({ layer, write, authored, color }) {
      if (layer !== 'color') return write()
      return write({ transform: undefined }, { fill: authored ? color : plates.ordinary.paper })
    },
  }
  const { markup } = pictures(pie, {}, 'wide', plates, 0)
  assert.match(markup, /<path [^>]*data-fill="own"/)
  assert.match(markup, /<path [^>]*data-fill="paper"/)
  assert.doesNotMatch(markup, /transform="translate\(/)
})
