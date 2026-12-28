/** Settled moments, without the player or the compiler. The positions come from the checkout drawings. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromHtml } from 'hast-util-from-html'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { dark, light, ratio } from './palettes.mjs'
import { automaticScene, scene } from './sequence-play-fixtures.mjs'

const waiting = 'Waiting · For the bank’s answer'
const parse = (result) => fromHtml(value(result), { fragment: true }).children[0]
const words = (node) => node.value ?? node.children.map(words).join('')
const figure = (input, mode) => parse(renderFigure(input, { instanceId: 'checkout', mode }))
const find = (node, match) => match(node) ? [node] : (node.children ?? []).flatMap((n) => find(n, match))
const byClass = (root, name) => find(root, (n) => n.properties?.className?.includes(name))

// Read coordinates in the drawing, and the ink of the actual words even when a tspan changes it.
function marks(root) {
  const all = []
  function visit(node, left, top, inherited) {
    const p = node.properties
    if (!p) return
    const [, dx = 0, dy = 0] = /translate\(([-.\d]+)[ ,]+([-.\d]+)\)/.exec(p.transform) ?? []
    const x = left + Number(dx)
    const y = top + Number(dy)
    const style = { ...inherited, ...p }
    const tag = node.tagName
    const runs = tag === 'text' ? node.children.map((child) => ({
      ...style, ...child.properties, text: words(child),
    })) : []
    all.push({
      ...style, tag, runs, text: words(node),
      x: x + Number(p.x ?? 0), y: y + Number(p.y ?? 0),
    })
    const { dataRoute, dataTerminal, dataLegend, dataNode, fill, stroke, strokeWidth, fontWeight } = style
    const pass = { dataRoute, dataTerminal, dataLegend, dataNode, fill, stroke, strokeWidth, fontWeight }
    for (const child of node.children) visit(child, x, y, pass)
  }
  visit(root, 0, 0, {})
  return all
}

const draw = (step, layout = 'wide', mode = 'light', input = scene, colors) =>
  marks(parse(renderSvg(input, { layout, mode, step, colors })))
const body = (m) => m.tag === 'text' && !m.dataNode && m.dataLegend === undefined
function label(svg, words) {
  const found = svg.filter((m) => body(m) && m.text === words)
  assert.equal(found.length, 1, 'Expected one label saying ' + words)
  return found[0]
}
function at(svg, tag, x, y) {
  const mark = svg.find((m) => m.tag === tag && m.x === x && m.y === y)
  assert.ok(mark, 'Missing ' + tag + ' at ' + x + ', ' + y)
  return mark
}

function message(svg, key, text, [line, width, ink, weight]) {
  const wire = svg.find((m) => m.dataRoute === key && ['path', 'line'].includes(m.tag))
  const head = svg.find((m) => m.dataTerminal === key && m.tag === 'path')
  assert.ok(wire && head, key)
  assert.deepEqual([wire.stroke, +wire.strokeWidth, head.fill], [line, width, line], key)
  const written = label(svg, text)
  for (const r of written.runs)
    assert.deepEqual([r.fill, +r.fontWeight, +r.fontSize], [ink, weight, 13], text)
}

const positions = {
  wide: { wait: [245, 206], done: [324, 390], ground: [47, 265], other: [47, 467], slip: 9 },
  compact: { wait: [48, 164], done: [127, 340], ground: [7, 220], other: [7, 414], slip: 6 },
}

for (const [mode, p, quietLine, quietText] of [
  ['light', light, '#b3bdb8', '#6a7772'],
  ['dark', dark, '#4c5c55', '#8fa39a'],
]) {
  const current = [p.action, 2.5, p.action, 700]
  const past = [p.stroke, 1.5, p.heading, 600]
  const later = [p.line, 1.5, p.muted, 600]
  const skipped = [quietLine, 1.25, quietText, 600]

  for (const [layout, { wait, done, ground, other, slip }] of Object.entries(positions)) {
    const variant = layout + ', ' + mode
    const read = (step) => draw(step, layout, mode)

    test('all messages of this step are blue, earlier ones ordinary and later ones gray, ' + variant, () => {
      for (const [step, first, last] of [['charge', current, later], ['answer', past, current]]) {
        const svg = read(step)
        message(svg, 'checkout>payments', 'Pay for order', first)
        message(svg, 'payments>bank', 'Charge $42', first)
        message(svg, 'bank>payments', 'Approved', last)
        message(svg, 'payments>checkout', 'Paid', last)
      }
    })

    test('only the played branch has a ground and the other says why it is quiet, ' + variant, () => {
      for (const step of ['charge', 'answer']) {
        const svg = read(step)
        message(svg, 'bank>payments#2', 'Declined', skipped)
        const heading = label(svg, 'Or Declined · not this time')
        assert.ok(heading.runs.every((r) => r.fill === quietText))
        label(svg, 'Either Approved')
        assert.equal(label(svg, 'Declined').stroke, p.paper)
        assert.equal(at(svg, 'rect', ...ground).fill, p.workGround)
        const outline = at(svg, 'rect', other[0] - slip, other[1] - slip)
        assert.deepEqual([outline.stroke, outline.fill], [quietLine, 'none'])
        assert.ok(!svg.some((m) => m.tag === 'rect' && m.x === other[0] && m.y === other[1]))
      }
    })

    test('amber lasts only until the reply and a later state has a quiet outline, ' + variant, () => {
      const charge = read('charge')
      const amber = at(charge, 'rect', ...wait)
      assert.deepEqual([amber.fill, amber.stroke], ['#f4b740', '#121816'])
      const later = at(charge, 'rect', ...done)
      assert.deepEqual([later.fill, later.stroke], [p.face, quietLine])
      assert.equal(label(charge, 'Done').runs[0].fill, quietText)
      const answer = read('answer')
      for (const [where, text] of [[wait, waiting], [done, 'Done']]) {
        const plain = at(answer, 'rect', ...where)
        assert.equal(plain.fill, p.face)
        assert.notEqual(plain.stroke, quietLine)
        assert.notEqual(label(answer, text).runs[0].fill, quietText)
      }
    })

    test('the whole still gives both outcomes equal weight and keeps the wait amber, ' + variant, () => {
      const svg = read()
      for (const edge of scene.edges) message(svg, edge.id, edge.label, past)
      assert.equal(at(svg, 'rect', ...wait).fill, '#f4b740')
      assert.equal(at(svg, 'rect', ...done).fill, p.face)
      for (const xy of [ground, other]) assert.equal(at(svg, 'rect', ...xy).fill, p.workGround)
      label(svg, 'Or Declined')
      assert.ok(!svg.some((m) => body(m) && m.text.includes('not this time')))
    })
  }

  test('quiet words stay readable on a team’s ' + mode + ' paper and label face', () => {
    const colors = {
      light: { paper: '#efe2dd', line: '#aa8080' },
      dark: { paper: '#322035', line: '#8d6382' },
    }
    const svg = draw('charge', 'wide', mode, scene, colors)
    const paper = colors[mode].paper
    assert.equal(svg.find((m) => m.tag === 'rect').fill, paper)
    const face = at(svg, 'rect', 324, 390).fill
    for (const text of ['Declined', 'Or Declined · not this time', 'Done']) {
      for (const { fill } of label(svg, text).runs) {
        assert.notEqual(fill, quietText)
        assert.ok(ratio(fill, text === 'Done' ? face : paper) >= 4.5, text + ' in ' + fill)
      }
    }
    const wire = svg.find((m) => m.dataRoute === 'bank>payments#2' && m.tag === 'path')
    assert.notEqual(wire.stroke, quietLine)
  })

  for (const [step, poster, caption] of [
    [undefined, 1400, ''],
    ['charge', 1400, 'Step 1 of 2 · Payments asks the bank to charge the card'],
    ['answer', 4600, 'Step 2 of 2 · The bank approves, and checkout can finish'],
  ]) {
    test('the ' + mode + ' figure opens on ' + (step ?? 'the whole story') + ' in both sizes', () => {
      const input = structuredClone(scene)
      if (step) delete input.story.whole
      input.story.poster = poster
      const page = figure(input, mode)
      const previews = byClass(page, 'relay-preview').map(words)
      assert.equal(previews.length, caption ? 1 : 0)
      if (caption) assert.ok(previews[0].startsWith(caption), previews[0])
      const drawings = find(page, (n) => n.tagName === 'svg' && n.properties.dataLayout)
      assert.deepEqual(drawings.map((n) => n.properties.dataLayout), ['wide', 'compact'])
      for (const drawing of drawings) {
        const svg = marks(drawing)
        message(svg, 'payments>bank', 'Charge $42', step === 'charge' ? current : past)
        message(svg, 'bank>payments', 'Approved', !step ? past : step === 'charge' ? later : current)
        label(svg, step ? 'Or Declined · not this time' : 'Or Declined')
        const { wait } = positions[drawing.properties.dataLayout]
        assert.equal(at(svg, 'rect', ...wait).fill, step === 'answer' ? p.face : '#f4b740')
      }
    })
  }
}

for (const [layout, { wait, done }] of Object.entries(positions)) {
  test('state icons and words sit inside the 26 px label at their mock offsets, ' + layout, () => {
    const svg = draw('charge', layout)
    for (const [[x, y], w, text] of [[wait, 230, waiting], [done, 72, 'Done']]) {
      const box = at(svg, 'rect', x, y)
      assert.deepEqual([+box.width, +box.height, +box.rx, +box.strokeWidth], [w, 26, 4, 1.25])
      assert.equal(+at(svg, 'path', x + 9, y + 7).strokeWidth, 1.6)
      const written = label(svg, text)
      assert.deepEqual([written.x, written.y, +written.fontSize], [x + 26, y + 17.5, 13])
    }
    const runs = label(svg, waiting).runs
    assert.ok(runs.every((r) => r.fill === '#121816'))
    assert.equal(+runs.find((r) => r.text.includes('Waiting')).fontWeight, 650)
    assert.equal(+runs.find((r) => r.text.includes('answer')).fontWeight, 400)
  })

  test('nothing moves between the charge, the answer and the whole still, ' + layout, () => {
    function geometry(step) {
      const svg = draw(step, layout)
      const texts = [...scene.edges.map((e) => e.label), waiting, 'Done']
      return {
        view: svg[0].viewBox,
        labels: texts.map((text) => {
          const { x, y } = label(svg, text)
          return [x, y]
        }),
        wires: svg.filter((m) => m.dataRoute && m.tag === 'path').map((m) => m.d),
        names: svg.filter((m) => m.dataNode && m.tag === 'text' &&
          (layout === 'compact' || !['Waiting', 'Done'].includes(m.text)))
          .map(({ text, x, y }) => [text, x, y]),
        // The whole still has no line for a state in its names, which the next test holds.
        boxes: svg.filter((m) => m.tag === 'rect' && m.stroke && !m.dataLegend && !m.dataNode)
          .map(({ x, y, width, height }) => [x, y, width, height]).sort(),
      }
    }
    const charge = geometry('charge')
    assert.equal(charge.wires.length, 5)
    if (layout === 'compact') assert.deepEqual(charge.names, [
      ['Checkout', 12, 30], ['Payments', 122, 30], ['Card', 232, 22], ['provider', 232, 38],
    ])
    assert.deepEqual(geometry('answer'), charge)
    assert.deepEqual(geometry(), charge)
  })
}

test('the wide names report just the current state during play and no state on the whole still', () => {
  for (const [step, status] of [['charge', 'Waiting'], ['answer', 'Done'], [undefined, '']]) {
    const svg = draw(step)
    const name = svg.filter((m) => m.dataNode === 'payments')
    const text = name.filter((m) => m.tag === 'text')
    assert.deepEqual(text.map((m) => m.text), ['Payments', status].filter(Boolean))
    if (status) assert.deepEqual([text[1].x, text[1].y, +text[1].fontSize], [311, 66, 13])
    const box = name.find((m) => m.tag === 'rect')
    assert.deepEqual([box.x, box.y, +box.width, +box.height], [280, 14, 160, status ? 72 : 48])
    assert.equal(box.fill, step === 'charge' ? '#f4b740' : '#ffffff')
  }
})

test('a figure keeps the room for a state before Play, because nothing may move when it plays', () => {
  const box = marks(byClass(figure(scene), 'relay-map')[0].children[0])
    .find((m) => m.dataNode === 'payments' && m.tag === 'rect')
  assert.equal(+box.height, 72)
})

test('on the whole still a line starts at its name, a message meets a new name in the middle, and a frame fits', async () => {
  const still = value(await compile(`sequenceDiagram
%%@relay 1
box Shop
participant a as Orders
participant b as Stripe
end
%%@step ask "Ask"
a->>b: Pay
%%@state b waiting
%%@state a running
%%@step make "Make"
create participant c as Receipt
b->>c: Write
%%@state c done
c->>b: Written`))
  const svg = draw(undefined, 'wide', 'light', still)
  const step = draw('ask', 'wide', 'light', still)
  const name = (from, id) => from.find((m) => m.dataNode === id && m.tag === 'rect')
  const starts = svg.filter((m) => m.tag === 'path' && /^M\S+ \S+V/.test(m.d ?? ''))
    .map((m) => m.d.match(/^M(\S+) (\S+)V/).slice(1).map(Number))
  for (const id of ['a', 'b', 'c']) {
    const { x, y, width, height } = name(svg, id)
    assert.equal(+height, +name(step, id).height - 24)
    assert.ok(starts.some(([left, top]) => left === x + width / 2 && top === y + +height), id)
  }
  const made = name(svg, 'c')
  const arrow = svg.find((m) => m.dataRoute === 'b>c' && m.tag === 'path')
  assert.equal(made.y + made.height / 2, +/^M\S+ (\S+)L/.exec(arrow.d)[1])
  const frame = (from) => from.find((m) => m.tag === 'rect' && +m.rx === 7 && m.stroke)
  assert.equal(+frame(svg).height, +frame(step).height - 24)
})

function unresolved() {
  const input = structuredClone(scene)
  input.sequence.items[3].branches[0].items.pop()
  const last = input.story.steps[1].timed[1]
  delete last.states
  last.writes = []
  input.transcript[1].events.pop()
  input.transcript[1].outcome = 'Payments — waiting, For the bank’s answer'
  for (const { sequence } of Object.values(input.layouts)) sequence.states.pop()
  return input
}

test('an unresolved wait stays amber through the last step', () => {
  const svg = draw('answer', 'wide', 'light', unresolved())
  assert.equal(at(svg, 'rect', 245, 206).fill, '#f4b740')
  label(svg, waiting)
})

test('an automatic step highlights just its own occurrence of a repeated message', () => {
  const svg = draw('message-3', 'compact', 'light', automaticScene(4))
  message(svg, 'checkout>payments', 'Ask 1', ['#36443e', 1.5, '#3b4843', 600])
  message(svg, 'checkout>payments#2', 'Ask 3', ['#2254b5', 2.5, '#2254b5', 700])
  message(svg, 'payments>checkout#2', 'Answer 4', ['#63726c', 1.5, '#52605b', 600])
})

for (const form of ['relations', 'description']) {
  test('both states and the skipped branch appear in order in the ' + form, () => {
    const text = form === 'relations'
      ? words(byClass(figure(scene, 'light'), 'relay-relations')[0])
      : words(parse(renderSvg(scene)).children.find((n) => n.tagName === 'desc'))
    assert.match(text, /Charge \$42.*Payments.{0,6}waiting · For the bank’s answer.*Either Approved/i)
    assert.match(text, /Paid.*Payments.{0,6}done.*Or Declined · not this time.*Payments: Declined/i)
  })
}

test('a standalone export without a requested step honors the author’s chosen poster', () => {
  const input = structuredClone(scene)
  delete input.story.whole
  input.story.poster = 4600
  const svg = draw(undefined, 'wide', 'light', input)
  message(svg, 'bank>payments', 'Approved', ['#2254b5', 2.5, '#2254b5', 700])
  assert.equal(at(svg, 'rect', 245, 206).fill, '#ffffff')
})

// Replace Done with a note. Leave room in the second branch for a note, a busy bar and a cross.
function annotated() {
  const input = unresolved()
  const [yes, no] = input.sequence.items[3].branches
  const note = (key, text) => ({ type: 'note', key, text, parts: ['payments'], side: 'over' })
  yes.items.push(note('item-5', 'Issue receipt'))
  no.items.unshift({ type: 'end', key: 'item-6', part: 'bank' })
  no.items.push(
    { type: 'busy', key: 'item-7', part: 'payments', on: true },
    note('item-8', 'Try again'),
    { type: 'busy', key: 'item-9', part: 'payments', on: false },
  )
  for (const g of Object.values(input.layouts)) {
    const { lines, frames, rows } = g.sequence
    const [, { x }, bank] = lines
    const [, , , paid, declined] = g.routes
    const y = declined.points[0].y
    g.height += 48
    frames[1].h += 48
    if (rows.length) rows[1].bottom += 48
    lines[0].bottom = lines[1].bottom = g.height
    bank.bottom = y
    bank.ended = { x: bank.x - 112, y: y + 18, lines: ['Card provider ends'] }
    declined.points[1].x += 4
    declined.distances[1] -= 4
    g.sequence.bars = [{ id: 'item-7', x: x - 4, y, w: 8, h: 54 }]
    g.sequence.notes = [
      { id: 'item-5', x: x - 55, y: paid.points[0].y + 12, w: 110, h: 34, lines: ['Issue receipt'] },
      { id: 'item-8', x: x - 55, y: y + 26, w: 110, h: 34, lines: ['Try again'] },
    ]
  }
  return input
}

test('a note follows the message above it, while a skipped note stays quiet', () => {
  const input = annotated()
  for (const [step, approved, declined] of [
    [undefined, light.ink, light.ink],
    ['charge', light.muted, '#6a7772'],
    ['answer', light.ink, '#6a7772'],
  ]) {
    const svg = draw(step, 'wide', 'light', input)
    assert.equal(label(svg, 'Issue receipt').runs[0].fill, approved)
    assert.equal(label(svg, 'Try again').runs[0].fill, declined)
  }
})

test('busy bars and end marks fade with the skipped branch only during play', () => {
  const input = annotated()
  const looks = [[undefined, light.stroke, light.muted], ['answer', '#b3bdb8', '#6a7772']]
  for (const [step, line, text] of looks) {
    const svg = draw(step, 'wide', 'light', input)
    assert.equal(at(svg, 'rect', 356, 530).stroke, line)
    const cross = svg.find((m) => m.tag === 'path' && +m.strokeWidth === 2 && !m.dataNode)
    assert.ok(cross)
    assert.equal(cross.stroke, line)
    assert.equal(label(svg, 'Card provider ends').runs[0].fill, text)
  }
})

test('a second wait replaces the first amber label during play, but both are amber on the still', () => {
  const input = structuredClone(scene)
  const next = input.sequence.items[3].branches[0].items[2]
  next.state = 'waiting'
  next.detail = 'For a receipt'
  input.story.steps[1].timed[1].writes = [['payments', 'state', 'waiting', 'For a receipt']]
  input.transcript[1].events[2] = 'Payments — waiting · For a receipt'
  input.transcript[1].outcome = 'Payments — waiting, For a receipt'
  for (const { sequence } of Object.values(input.layouts)) {
    const label = sequence.states[1]
    Object.assign(label, { x: sequence.lines[1].x - 100, w: 200, lines: ['Waiting · For a receipt'] })
  }
  for (const [step, first, second] of [
    ['charge', '#f4b740', '#ffffff'], ['answer', '#ffffff', '#f4b740'], [undefined, '#f4b740', '#f4b740'],
  ]) {
    const svg = draw(step, 'wide', 'light', input)
    assert.equal(at(svg, 'rect', 245, 206).fill, first)
    assert.equal(at(svg, 'rect', 260, 390).fill, second)
  }
})
