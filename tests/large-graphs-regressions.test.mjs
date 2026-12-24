/** Larger flowcharts that were refused, took minutes, or passed a limit from another way in. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ELK from 'elkjs/lib/elk.bundled.js'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const fan = (count, link) =>
  'flowchart TD\n' + Array.from({ length: count }, (_, i) => `hub ${link(i)} p${i}`).join('\n')

/** A graph like the ones people paste: mostly links to what comes next, with teams, shapes and link text. */
function pasted(seed, least = 25, most = 60) {
  let state = seed * 7919
  const random = (most) => ((state = (state * 48271) % 2147483647) / 2147483647) * most
  const pick = (list) => list[Math.floor(random(list.length))]
  const count = least + Math.floor(random(most - least + 1))
  const teams = seed % 2 ? 0 : 2 + Math.floor(random(7))
  const part = (i) => 'p' + i + pick(['[Payment service]', '[(Customer data)]', '{Is it paid?}', '((Start))'])
  const parts = Array.from({ length: count }, (_, i) => part(i))
  const lines = teams
    ? Array.from({ length: teams }, (_, team) =>
        [`subgraph t${team}[Team ${team}]`, ...parts.filter((_, i) => i % teams === team), 'end']).flat()
    : parts
  for (let i = 0; i < count * 1.4; i++) {
    const from = Math.floor(random(count - 1))
    const to = random(1) < 0.7 ? Math.min(count - 1, from + 1 + Math.floor(random(5))) : Math.floor(random(count))
    const words = pick(['', '', '|yes|', '|Send request|', '|Submit request to customer portal|'])
    if (from !== to) lines.push(`p${from} -->${words} p${to}`)
  }
  return 'flowchart TD\n' + lines.join('\n')
}

const drawn = async (source) => value(await compile(source))

test('a large graph full of longer links draws as if they were ordinary, on every page', async () => {
  const long = await drawn(fan(59, () => '---->'))
  const ordinary = await drawn(fan(59, () => '-->'))
  assert.deepEqual(long.layouts, ordinary.layouts)
})

test('a few longer links still move their parts in a large graph', async () => {
  const [long, ordinary] = await Promise.all(['--->', '-->'].map((first) =>
    drawn(fan(30, (i) => (i ? '-->' : first)))))
  assert.notDeepEqual(long.layouts.wide.boxes, ordinary.layouts.wide.boxes)
  assert.deepEqual(long.layouts.compact, ordinary.layouts.compact)
})

test('a fan whose first arrangement has no room for its words draws in the second', async () => {
  const { layouts } = await drawn(fan(24, (i) => (i % 2 ? '-->' : '-->|Sends request|')))
  assert.equal(layouts.wide.routes.filter((route) => route.label).length, 12)
})

test('a phone ignores a longer link even when it borrows a wider drawing', async () => {
  const link = (long) => (i) => (i === long ? '---->' : '-->') + '|Submit request to customer portal|'
  const [first, second] = await Promise.all([0, 1].map((long) => drawn(fan(25, link(long)))))
  assert.deepEqual(first.layouts.compact, second.layouts.compact)
})

test('a story keeps its lower limits when another kind of space comes before its step', () => {
  const parts = Array.from({ length: 25 }, (_, i) => 'p' + i).join('\n')
  const result = parse('flowchart LR\n' + parts + '\n%%@relay 1\n\u00a0%%@step act "Start"')
  assert.equal(result.ok, false)
  assert.deepEqual([result.diagnostics[0].code, result.diagnostics[0].range.line], ['E_LIMIT', 26])
})

test('layout refuses more invisible links than a drawing can have', async () => {
  const view = value(parse('flowchart LR\na --> b'))
  const spacers = Array.from({ length: 101 }, () => ({ from: 'a', to: 'b', length: 1 }))
  assert.equal((await layout({ ...view, spacers: spacers.slice(1) }, 1088)).ok, true)
  const refused = await layout({ ...view, spacers }, 1088)
  assert.equal(refused.ok, false)
})

for (const seed of [2, 3, 6, 8, 9, 13]) {
  test('a pasted graph with link text' + (seed % 2 ? '' : ' and groups') + ' draws, number ' + seed, async () => {
    const { layouts } = await drawn(pasted(seed))
    assert.ok(layouts.wide && layouts.compact)
  })
}

for (const seed of [2, 3]) {
  test('a small graph that no usual arrangement fits gets the room of a large one, number ' + seed, async () => {
    const { layouts } = await drawn(pasted(seed, 12, 24))
    assert.ok(layouts.wide && layouts.compact)
  })
}

/** Links from one part to 23 others, so that some have two. */
const doubled = (count, link) =>
  'flowchart TD\n' + Array.from({ length: count }, (_, i) => `hub ${link} p${i % 23}`).join('\n')

test('more than 40 links between few parts stay within the cheaper plans', async () => {
  const { layouts } = await drawn(doubled(41, '---->'))
  assert.deepEqual([layouts.wide.solves, layouts.compact.solves], [2, 1])
})

test('a small graph full of longer links draws as if they were ordinary', async () => {
  const [long, ordinary] = await Promise.all(['---->', '-->'].map((link) => drawn(doubled(40, link))))
  assert.deepEqual(long.layouts, ordinary.layouts)
})

test('a small graph with some longer links skips the plans that take longest', async () => {
  const some = 'flowchart TD\n' + Array.from({ length: 40 }, (_, i) =>
    `hub ${i < 8 ? '---->' : '-->'} p${i % 23}`).join('\n')
  const { layouts } = await drawn(some)
  assert.equal(layouts.wide.solves, 2)
})

test('a fan of 59 links with long text has room for all of it', async () => {
  const { layouts } = await drawn(fan(59, () => '-->|Submit request to customer portal|'))
  assert.equal(layouts.wide.routes.filter((route) => route.label).length, 59)
})

test('a large fan takes fewer ranks instead of growing ever taller', async () => {
  const view = value(parse(fan(59, (i) => (i % 2 ? '-->' : '-->|Sends request|'))))
  const { height } = value(await layout(view, 1088))
  // Four parts in a rank make it 2588.
  assert.ok(height < 1800, 'height: ' + height)
})

test('a phone borrows the wide drawing when the engine fails at every narrower width', async () => {
  const links = Array.from({ length: 8 }, (_, i) => `g -->|Check order| p${i}`).join('\n')
  const { layouts } = await drawn('flowchart TD\nsubgraph g[Group]\na\nend\n' + links)
  assert.equal(layouts.wide.width, 1088)
  assert.deepEqual(layouts.compact, layouts.wide)
})

for (const [where, more] of [['alone', 0], ['among 24 other parts', 24]]) {
  test('three links with text from a part to its own group leave on three sides, ' + where, async () => {
    const others = Array.from({ length: more }, (_, i) => '\nz' + i).join('')
    const own = '\na -->|Check order| g'.repeat(3)
    const { layouts } = await drawn('flowchart TD\nsubgraph g[Group]\na\nend' + own + others)
    for (const { boxes, groups: [group], routes } of Object.values(layouts)) {
      const part = boxes.find(({ id }) => id === 'a')
      const sideOf = ({ points: [start, end] }) => [
        ['above', start.y === part.y && end.y === group.y],
        ['below', start.y === part.y + part.h && end.y === group.y + group.h],
        ['left', start.x === part.x && end.x === group.x],
        ['right', start.x === part.x + part.w && end.x === group.x + group.w],
      ].find(([, holds]) => holds)?.[0]
      const sides = new Set(routes.map(sideOf))
      assert.ok(sides.size === 3 && !sides.has(undefined), [...sides].join())
      assert.ok(routes.every(({ label }) => label))
    }
  })
}

test('a small graph without groups or heavy links reports every attempt, and makes none twice', async (t) => {
  const engine = t.mock.method(ELK.prototype, 'layout')
  const { solves } = value(await layout(value(parse(pasted(3, 12, 24))), 1088))
  assert.deepEqual([engine.mock.callCount(), solves], [5, 5])
})

test('a fan from a group fits as few ranks as one from a part', async () => {
  const links = Array.from({ length: 59 }, (_, i) => `g -->|Check order| p${i}`).join('\n')
  const view = value(parse('flowchart TD\nsubgraph g[Group]\na\nend\n' + links))
  const { height } = value(await layout(view, 1088))
  assert.ok(height < 1800, 'height: ' + height)
})

test('a fan with long labels avoids the slow single-part ranks even below the story limits', async (t) => {
  const engine = t.mock.method(ELK.prototype, 'layout')
  const links = Array.from({ length: 22 }, (_, i) =>
    `a -->|Submit request to customer portal| b${i % 17}`).join('\n')
  const view = value(parse('flowchart TD\nsubgraph g[Orders]\na\nend\n' + links))
  const { solves } = value(await layout(view, 1088))
  assert.deepEqual([engine.mock.callCount(), solves], [3, 3])
})

test('a phone counts the earlier arrangements when a roomier group succeeds', async (t) => {
  const engine = t.mock.method(ELK.prototype, 'layout')
  const { solves } = value(await layout(value(parse(pasted(8, 18, 24))), 328))
  // The last one is the room a large graph has, because the roomier group is still wider than a phone.
  assert.deepEqual([engine.mock.callCount(), solves], [4, 4])
})

test('two labels between a part and its group get separate sides when they cannot share one', async () => {
  const { layouts } = await drawn(
    'flowchart TD\nsubgraph g[Orders]\na[API]\nend\na -->|Check order| g\ng -->|Order found| a',
  )
  for (const { routes: [out, back] } of Object.values(layouts)) {
    assert.ok(out.label && back.label)
    assert.notEqual(out.points[0].y, back.points[1].y)
  }
})

test('short labels between a part and its group keep their shared side', async () => {
  const { layouts } = await drawn('flowchart TD\nsubgraph g[Orders]\na[API]\nend\na -->|yes| g\ng -->|no| a')
  const ends = ({ routes: [out, back] }) => [out.points[0], back.points[1]]
  assert.deepEqual(ends(layouts.wide), [{ x: 544, y: 52 }, { x: 532, y: 52 }])
  assert.deepEqual(ends(layouts.compact), [{ x: 120, y: 92 }, { x: 108, y: 92 }])
})
