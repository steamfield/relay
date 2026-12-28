/** Flowcharts and state diagrams follow the look. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { all, drawn, fence, follows, look, read, scenesOf } from './look-fixtures.mjs'
import { renderSvg } from '@steamfield/relay/render'

await follows('flowchart', read('Examples/checkout.md'))
await follows('shapes', fence(`flowchart LR
  subgraph shop [Shop]
    a[[Framed]] --> b[(Store)] ==> c[Plain]
  end
  c -.-> d([Pill]) --> e((Circle)) --x f{Choice} --o g@{ shape: notch-rect, label: "Note" }`))
await follows('state', fence('stateDiagram-v2\n  [*] --> Open\n  state Open {\n    Idle --> Busy\n  }\n  Open --> [*]'))

test('a look with a value Relay doesn’t know is refused', async () => {
  const [scene] = await scenesOf(read('Examples/checkout.md'))
  for (const wrong of [{ ...look, print: 'neon' }, { ...look, glow: true }, { print: 'offset' }]) {
    const svg = renderSvg({ ...scene, look: wrong })
    assert.equal(svg.ok, false)
    assert.equal(svg.diagnostics[0].code, 'E_PAYLOAD')
    assert.match(svg.diagnostics[0].location, /^\$\.look/)
  }
})

test('an outline is heavier the more it says, in every look', async () => {
  const source = (await scenesOf(read('Examples/checkout.md'))).find((scene) => scene.nodes.some(({ inside }) => inside))
  const open = source.nodes.find(({ inside }) => inside).id
  const plain = source.nodes.find((node) => !node.inside && !node.outside && !node.rows.length).id
  const weightOf = (svg, id) => {
    const part = svg.slice(svg.indexOf(`data-node="${id}"`))
    return all(part.slice(0, part.indexOf('<text')), 'stroke-width')[0]
  }
  for (const line of ['fine', 'regular', 'heavy']) {
    const svg = drawn(source, 'wide', { line })
    assert.ok(weightOf(svg, open) > weightOf(svg, plain), line)
  }
})
