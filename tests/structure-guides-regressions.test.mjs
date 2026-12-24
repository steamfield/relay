/** Holds the guides to the numbers and the words they give for state, ER and class diagrams. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

const prepare = async (source) => value(await prepareDocument('```mermaid\n' + source + '\n```\n', { plain: true }))
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i)).join('\n')
const story = '\n%%@relay 1\n%%@step go "It goes"\n%%@send p0 -> p1'

/** Links between the first parts of a diagram, never the same pair twice. */
const pairs = (count, link) => lines(count, (i) => link(`p${i % 20}`, `p${(i % 20) + 1 + Math.floor(i / 20)}`))
const states = (count) => 'stateDiagram-v2\n' + lines(count - 1, (i) => `p${i} --> p${i + 1}`)
const moves = (count) => 'stateDiagram-v2\n' + pairs(count, (a, b) => `${a} --> ${b}`)
const composites = (count) => 'stateDiagram-v2\np0 --> p1\n' + lines(count, (i) => `state g${i} {\nm${i}\n}`)
const tables = (count) => 'erDiagram\n' + lines(count, (i) => `p${i}`)
const relations = (count) => 'erDiagram\n' + pairs(count, (a, b) => `${a} ||--o{ ${b} : has`)
const subgraphs = (count) => 'erDiagram\n' + lines(count, (i) => `subgraph g${i}\nm${i}\nend`)
const fields = (count) => 'erDiagram\np0 {\n' + lines(count, (i) => `int f${i}`) + '\n}'
const classes = (count) => 'classDiagram\n' + lines(count, (i) => `class p${i}`)
const uses = (count) => 'classDiagram\n' + pairs(count, (a, b) => `${a} --> ${b}`)
const namespaces = (count) => 'classDiagram\n' + lines(count, (i) => `namespace g${i} {\nclass m${i}\n}`)
const members = (count) => 'classDiagram\nclass p0 {\n' + lines(count, (i) => `int f${i}`) + '\n}'
const played = (source) => (count) => source(count) + story

/** What each guide says a diagram can hold, and the diagrams that hold it, in the order of the numbers. */
const stated = {
  'docs/author-guide': [
    [
      /A state diagram can have (\d+) states and (\d+) links, or (\d+) and (\d+) with a story\./,
      [states, moves, played(states), played(moves)],
    ],
    [
      /An ER or class diagram can have (\d+) tables or classes and (\d+) links, with (\d+) rows in each\./,
      [tables, relations, fields],
    ],
    [
      /An ER or class diagram can have (\d+) tables or classes and (\d+) links, with (\d+) rows in each\./,
      [classes, uses, members],
    ],
  ],
  'docs/install': [
    [
      /A state diagram without a story can have (\d+) states, (\d+) links and (\d+) groups\. With one it can have (\d+) states, (\d+) links, (\d+) groups/,
      [states, moves, composites, played(states), played(moves), played(composites)],
    ],
    [/An ER diagram can have (\d+) tables, (\d+) links and (\d+) groups/, [tables, relations, subgraphs]],
    [/a class diagram (\d+) classes, (\d+) links and (\d+) namespaces/, [classes, uses, namespaces]],
    [/A table or a class can have (\d+) rows\./, [fields]],
    [/A table or a class can have (\d+) rows\./, [members]],
  ],
}

/** The codes of the errors that keep a diagram from being drawn. A plain diagram over a limit only warns. */
const refused = async (source) =>
  (await prepare(source)).diagnostics.map(({ code }) => code).filter((code) => code.startsWith('E_'))

for (const [path, sentences] of Object.entries(stated))
  for (const [sentence, sources] of sentences)
    test(`${path}: ${sentence.source.replaceAll('(\\d+)', 'N').replaceAll('\\', '')} (${sources[0].name})`, async () => {
      const numbers = sentence.exec(document(path))?.slice(1).map(Number)
      assert.equal(numbers?.length, sources.length, 'the sentence with the limits')
      for (const [i, source] of sources.entries()) {
        assert.deepEqual(await refused(source(numbers[i])), [], `${numbers[i]} fit, number ${i + 1}`)
        assert.deepEqual(await refused(source(numbers[i] + 1)), ['E_LIMIT'], `one more doesn't, number ${i + 1}`)
      }
    })

const guide = document('docs/author-guide')

for (const [mark, words] of [
  ['||', 'one'],
  ['o|', 'one or none'],
  ['o{', 'any number'],
  ['|{', 'at least one'],
])
  test(`the author guide gives ${mark} the words a reader sees`, async () => {
    const said = new RegExp('`' + mark.replace(/[|{]/g, '\\$&') + '` (?:means )?' + words + '[ ,.]')
    assert.match(guide, said)
    const { roots } = await prepare(`erDiagram\n  Bill }o--${mark} Pot : fills`)
    assert.match(roots[0].html, new RegExp(`fills ${words} (of )?Pot`))
  })

for (const [arrow, words] of [
  ['--|>', 'is a kind of'],
  ['..|>', 'acts as'],
  ['--*', 'is part of'],
  ['--o', 'belongs to'],
  ['-->', 'knows about'],
  ['..>', 'uses'],
])
  test(`the author guide gives ${arrow} the words a reader sees`, async () => {
    assert.ok(guide.includes('`' + arrow + '` "' + words + '"') || guide.includes('`' + arrow + '` says "' + words + '"'))
    const { roots } = await prepare(`classDiagram\n  Bill ${arrow} Pot`)
    assert.match(roots[0].html, new RegExp(`Bill ${words} Pot`))
  })
