/** A drawing starts where its reader should, and a warning about its source says how to fix it. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { compile } from '@steamfield/relay'
import { value } from './fixtures.mjs'

const read = (name) => readFileSync(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
const prepare = async (source, settings) => value(await prepareDocument(source, { plain: 'warn', ...settings }))
const topOf = ({ boxes }, id) => boxes.find((box) => box.id === id).y

for (const layout of ['wide', 'compact'])
  test(`the ${layout} drawing of a system with loops back to its entry starts at the entry`, async () => {
    const { scene } = (await prepare(read('battle'))).roots[0].views[0]
    const drawn = scene.layouts[layout]
    const [clients, manager, east, west] = ['user', 'dns', 'a', 'b'].map((id) => topOf(drawn, id))
    assert.ok(clients < manager, 'Clients is above the traffic manager')
    assert.ok(manager < east && manager < west, 'the traffic manager is above both ways in')
    assert.equal(clients, Math.min(...drawn.boxes.map(({ y }) => y)))
  })

test('a graph that is nothing but loops is drawn the same way every time', async () => {
  const source = 'flowchart TB\n  a --> b --> c --> a\n  x --> y --> x\n  z --> z'
  const layouts = async () => value(await compile(source)).layouts
  assert.deepEqual(await layouts(), await layouts())
})

test('repeated membership says where the links between groups go', async () => {
  const { diagnostics } = await prepare(read('dense'))
  const { message, repair } = diagnostics.find((found) => found.message.includes('membership'))
  assert.match(message, /repeated membership/)
  assert.equal(repair, 'Keep each part in the group it is in first, and write links between groups after the last group.')
})

test('late sequence settings are all named, with the place they go', async () => {
  const source = [
    '```mermaid', 'sequenceDiagram', '  a->>b: Ask', '  b-->>a: Answer', '  %%@relay 1', '  %%@view talk',
    '  %%@poster 2', '```', '',
  ].join('\n')
  const [found] = (await prepareDocument(source)).value.diagnostics
  assert.equal(found.code, 'E_SYNTAX')
  assert.equal(found.range.line, 5)
  assert.match(found.message, /lines 5, 6 and 7/)
  assert.match(found.repair, /before the first message/)
})
