/** A checked pie has one part, one drawing per layout and the name promised by the part that opens it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, encodeIndex, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene as flowchart } from './nested-fixtures.mjs'
import { paintedPieScene, pieScene } from './pictures-fixtures.mjs'


function refused(result) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['E_PAYLOAD'])
  assert.equal(result.diagnostics[0].cause, undefined)
}

for (const [name, scene] of [['plain', pieScene], ['authored', paintedPieScene]]) {
  test('a pie with ' + name + ' colors keeps its numbers and both drawings', () => {
    assert.deepEqual(value(validateScene(structuredClone(scene))), scene)
  })
}

for (const [name, original, change] of [
  ['a different part in place of picture', pieScene, (scene) => {
    scene.nodes[0].id = 'slice'
    for (const layout of Object.values(scene.layouts)) layout.boxes[0].id = 'slice'
  }],
  ['a second part', pieScene, (scene) => {
    scene.nodes.push({ ...scene.nodes[0], id: 'slice' })
    for (const layout of Object.values(scene.layouts))
      layout.boxes.push({ ...layout.boxes[0], id: 'slice' })
  }],
  ['a box narrower than the drawing', pieScene, (scene) => scene.layouts.wide.boxes[0].w--],
  ['a phone box shorter than the drawing', pieScene, (scene) => scene.layouts.compact.boxes[0].h--],
  ['a drawing cropped to one pixel', pieScene, (scene) => {
    const { wide } = scene.layouts
    wide.height = wide.picture.height = wide.boxes[0].h = 1
  }],
  ['a drawing one pixel shorter than its shape', pieScene, (scene) => {
    const { wide } = scene.layouts
    wide.height = wide.picture.height = --wide.boxes[0].h
  }],
  ['a flowchart with picture data', flowchart, (scene) => (scene.picture = pieScene.picture)],
  ['a picture with source', pieScene, (scene) => (scene.picture.source = 'pie')],
  ['a pie without its data', pieScene, (scene) => delete scene.picture],
  ['a pie without its phone drawing', pieScene, (scene) => delete scene.layouts.compact.picture],
  ['an unknown element in the phone drawing', pieScene, (scene) => {
    const { picture } = scene.layouts.compact
    picture.svg = picture.svg.replace('</svg>', '<image/></svg>')
  }],
  ['a third authored color with only two supplied', paintedPieScene, (scene) => {
    const { picture } = scene.layouts.wide
    picture.svg = picture.svg.replace('@own0', '@own2')
  }],
]) {
  test('a prepared diagram refuses ' + name, () => {
    const input = structuredClone(original)
    value(validateScene(input))
    change(input)
    refused(validateScene(input))
  })
}

test('checking a picture refuses an accessor without reading it', () => {
  const scene = structuredClone(pieScene)
  value(validateScene(scene))
  let reads = 0
  const { picture } = scene.layouts.wide
  const { svg } = picture
  Object.defineProperty(picture, 'svg', {
    enumerable: true,
    get() {
      reads++
      return svg
    },
  })
  refused(validateScene(scene))
  assert.equal(reads, 0)
})

const part = (id, inside = null) => ({ id, inside, outside: false })
const index = {
  version: 1,
  scope: 'shop',
  views: [
    {
      figureId: 'shop-v0', path: 'shop', title: 'Shop', groups: [], edges: [],
      nodes: [part('support', { type: 'picture', count: 1, name: 'Pie chart' })],
    },
    {
      figureId: 'shop-v1', path: 'shop.support', title: 'Support', type: 'picture', name: 'Pie chart',
      nodes: [part('picture')], groups: [], edges: [],
    },
  ],
}

test('the index keeps the name of the chart Support opens', () => {
  const wire = value(encodeIndex(index))
  assert.deepEqual(JSON.parse(wire).views[0].nodes[0].inside, { type: 'picture', count: 1, name: 'Pie chart' })
  assert.deepEqual(value(decodeIndex(wire)), index)
})

for (const [name, change] of [
  ['a part promising a timeline and opening a pie', ([shop]) => (shop.nodes[0].inside.name = 'Timeline')],
  ['a chart name on a flowchart', ([shop]) => (shop.name = 'Pie chart')],
  ['no name on a picture', ([, pie]) => delete pie.name],
  ['no name on the part opening a picture', ([shop]) => delete shop.nodes[0].inside.name],
  ['a count of two for one picture', ([shop]) => (shop.nodes[0].inside.count = 2)],
  ['a second part in a picture', ([, pie]) => pie.nodes.push(part('other'))],
  ['a part opening a real view inside a picture', (views) => {
    views[1].nodes[0].inside = { type: 'flowchart', count: 1 }
    views.push({
      figureId: 'shop-v2', path: 'shop.support.picture', title: 'More',
      nodes: [part('help')], groups: [], edges: [],
    })
  }],
]) {
  test('the index refuses ' + name, () => {
    const input = structuredClone(index)
    value(encodeIndex(input))
    change(input.views)
    refused(encodeIndex(input))
    refused(decodeIndex(JSON.stringify(input)))
  })
}
