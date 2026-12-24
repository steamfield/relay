/** Sequences with blocks, notes, boxes and bars, from Mermaid to a drawing. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene, source } from './sequence-blocks-fixtures.mjs'

test('a published scene can hold a block', () => {
  assert.deepEqual(value(validateScene(scene)), scene)
})

test('two answers from the bank compile to a frame each', async () => {
  assert.deepEqual(value(await compile(source)), scene)
})

const docs = await readFile(new URL('./mermaid/sequence-docs.md', import.meta.url), 'utf8')
for (const [, name, body] of docs.matchAll(/^## (.+)\n\n```mermaid\n([\s\S]*?)^```$/gm))
  test('Mermaid’s own example draws: ' + name, async () => {
    const { layouts, edges } = value(await compile(body))
    for (const { routes } of Object.values(layouts)) assert.equal(routes.length, edges.length)
  })
