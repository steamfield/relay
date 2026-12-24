/** Keeps the fixtures of the types Mermaid draws true to the real Mermaid, the tables and the contracts. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateScene } from '@steamfield/relay/payload'
import { pictureTypes } from '../dist/picture/kinds.js'
import { marked, variables } from '../dist/picture/marks.js'
import { load } from '../dist/picture/mermaid.js'
import { parseMarked } from '../dist/picture/svg.js'
import { value } from './fixtures.mjs'
import { drawnWith, typeExamples } from './pictures-types-fixtures.mjs'

const mermaid = await load()

for (const [kind, { view, drawings, trees, scene }] of Object.entries(typeExamples)) {
  test(`the ${kind} fixture is what Mermaid draws, with a role for every color`, async () => {
    const { section, config: always } = pictureTypes[kind]
    for (const [layout, { config, sizes, header = ['', ''] }] of Object.entries(drawnWith[kind])) {
      const { variables: colors, markers } = variables(view.picture)
      const { svg } = await mermaid.render('fixture', view.picture.source.replace(...header), {
        config: {
          theme: 'base',
          deterministic: true,
          output: { cssVariables: false, dataAst: false },
          [section]: { ...always, ...config },
          themeVariables: { fontFamily: 'system-ui, sans-serif', ...colors, ...sizes },
        },
      })
      assert.equal(marked(svg, markers), drawings[layout])
      assert.deepEqual(JSON.parse(JSON.stringify(parseMarked(drawings[layout], 0))), trees[layout])
    }
  })

  test(`the ${kind} fixture is a scene a page takes`, () => {
    assert.equal(value(validateScene(scene)).picture.kind, kind)
  })
}
