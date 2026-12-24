/** What a reader sees and hears of a sequence diagram, drawn from layouts written by hand. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay'
import { value } from './fixtures.mjs'
import { phone, scene, view, wide } from './sequence-fixtures.mjs'

const [checkout, payments, bank] = view.nodes
const pink = '#a62a70'
const ordinary = '#36443e'

/** One message. The rest of a scene follows from its messages and participants. */
const say = (from, to, label, more = {}) => ({ from, to, label, ...more })
const pay = (more) => say('checkout', 'payments', 'Pay for order', more)

/** The fixture's own arithmetic, for other messages and participants. A name can have its phone lines. */
function talk(messages, people = [checkout, payments, { ...bank, short: ['Card', 'provider'] }]) {
  const seen = {}
  const sent = messages.map(({ number, lines, ...m }) => {
    const pair = m.from + '>' + m.to
    seen[pair] = (seen[pair] ?? 0) + 1
    return { m, number, lines, id: seen[pair] > 1 ? pair + '#' + seen[pair] : pair }
  })
  const scrolls = people.length > 3
  const layout = (base, { gap, first, w, h, top, pitch, start, width, small }) => {
    const x = (id) => first + gap * people.findIndex((p) => p.id === id)
    let y = start - pitch
    const routes = sent.map(({ m, lines, id }) => {
      y += pitch
      const [from, to] = [x(m.from), x(m.to)]
      const loop = from === to
      const at = loop
        ? [
            [from, y - 8],
            [from + 30, y - 8],
            [from + 30, y + 14],
            [from, y + 14],
          ]
        : [
            [from, y],
            [to, y],
          ]
      const label = loop
        ? { x: from + 90, y: y + 7 }
        : { x: (from + to) / 2, y: y - 10 - 16 * ((lines?.length ?? 1) - 1) }
      if (loop) y += 14
      return {
        key: id,
        points: at.map(([x, y]) => ({ x, y })),
        label: m.label ? { ...label, ...(lines && { lines }) } : null,
        distances: loop ? [0, 30, 52, 82] : [0, Math.abs(to - from)],
      }
    })
    const bottom = y + 26
    const repeat = bottom > 640
    return {
      ...base,
      width,
      height: repeat ? bottom + h + 8 : bottom,
      boxes: people.map((p, i) => {
        const lines = (small && p.short) || [p.label]
        const titleY = small ? (p.above ? 36 : lines.length > 1 ? 20 : 28) : 29
        return {
          ...base.boxes[0],
          id: p.id,
          x: first + gap * i - w / 2,
          y: top,
          w,
          h,
          titleY,
          detailY: h,
          lines,
        }
      }),
      routes,
      sequence: {
        ...base.sequence,
        ...(small && { names: scrolls ? 'scroll' : 'row' }),
        ...(repeat && { repeat: bottom }),
        lines: people.map((p) => ({ part: p.id, x: x(p.id), top: top + h, bottom })),
      },
    }
  }
  const desktop = {
    gap: 248,
    first: 112,
    w: 160,
    h: 48,
    top: 14,
    pitch: 50,
    start: 120,
    width: 248 * people.length - 24,
  }
  const row = { gap: 110, first: 53, w: 100, h: 46, top: 2, pitch: 46, start: 106, width: 328, small: true }
  const sideways = { ...row, gap: 104, first: 52, w: 88, width: 104 * people.length }
  return {
    ...scene,
    nodes: people.map(({ short, above, ...part }) => part),
    edges: sent.map(({ m, id }) => ({ id, style: 'solid', weight: 'normal', heavy: false, ...m })),
    sequence: {
      items: sent.map(({ number, id }) => ({ type: 'message', key: id, ...(number && { number }) })),
    },
    layouts: { wide: layout(wide, desktop), compact: layout(phone, scrolls ? sideways : row) },
  }
}

const plainText = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')

/** Every element with its text and where its own origin is. `get` also finds what it inherits. */
function draw(scene, layout = 'wide') {
  const all = []
  const open = []
  for (const [, end, tag, written, empty, words] of value(renderSvg(scene, { layout })).matchAll(
    /<(\/?)(\w+)([^>]*?)(\/?)>|([^<]+)/g,
  )) {
    if (words) for (const element of open) element.text += plainText(words)
    else if (end) open.pop()
    else {
      const own = Object.fromEntries(
        [...written.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k, plainText(v)]),
      )
      const parent = open.at(-1)
      const [, dx = 0, dy = 0] = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(own.transform) ?? []
      const element = {
        tag,
        own,
        text: '',
        x: (parent?.x ?? 0) + Number(dx),
        y: (parent?.y ?? 0) + Number(dy),
        get: (name) => own[name] ?? parent?.get(name),
      }
      all.push(element)
      if (!empty) open.push(element)
    }
  }
  return all
}
const all = (drawn, name) => drawn.flatMap(({ own }) => own[name] ?? [])
const texts = (drawn) =>
  drawn
    .filter(({ tag }) => tag === 'text')
    .map((e) => ({
      ...e,
      x: e.x + Number(e.own.x),
      y: e.y + Number(e.own.y),
      size: Number(e.get('font-size')),
    }))
const names = (drawn) => texts(drawn).filter((e) => e.get('data-node') !== undefined)
const legend = (drawn) => texts(drawn).filter((e) => e.get('data-legend') !== undefined)
/** The words between the participants and the legend. */
const spoken = (drawn) =>
  texts(drawn).filter((e) =>
    ['data-node', 'data-legend', 'aria-hidden'].every((name) => e.get(name) === undefined),
  )

/** The points a path or a line goes through, before its transform. */
function corners({ tag, own }) {
  if (tag === 'line')
    return [[+own.x1, +own.y1], [+own.x2, +own.y2]]
  const found = []
  let [x, y] = [0, 0]
  for (const [, letter, rest] of (own.d ?? '').matchAll(/([a-z])([^a-z]*)/gi)) {
    const [fromX, fromY] = letter === letter.toLowerCase() ? [x, y] : [0, 0]
    const numbers = (rest.match(/-?[\d.]+/g) ?? []).map(Number)
    if (/z/i.test(letter)) continue
    if (/h/i.test(letter)) x = fromX + numbers[0]
    else if (/v/i.test(letter)) y = fromY + numbers[0]
    else [x, y] = [fromX + numbers.at(-2), fromY + numbers.at(-1)]
    found.push([x, y])
  }
  return found
}
/** The mark at one end of a message, by its look: a filled head has ink above the line, below it, or both. */
function marks(drawn, key, [x, y]) {
  return drawn
    .filter((e) => e.get('data-terminal') === key && e.own.transform && Math.hypot(e.x - x, e.y - y) < 0.01)
    .map((e) => {
      if (e.own['data-end']) return e.own['data-end']
      const heights = corners(e).map(([, y]) => y)
      const [above, below] = [Math.min(...heights) < 0, Math.max(...heights) > 0]
      return above && below ? 'arrow' : above ? 'half-top' : 'half-bottom'
    })
}
const lineOf = (drawn, key) => drawn.find((e) => e.get('data-route') === key && corners(e).length > 1)
/** Every color a message and its ends are drawn in. */
const inks = (drawn, key) => {
  const shapes = drawn.filter(
    (e) => e.tag !== 'g' && [e.get('data-route'), e.get('data-terminal')].includes(key),
  )
  const used = shapes.flatMap((e) => [e.get('fill'), e.get('stroke')])
  return [...new Set(used.filter((color) => color && color !== 'none' && color !== '#ffffff'))]
}

test('each participant and message is drawn once and in order, in both drawings', () => {
  const sent = ['checkout>payments', 'payments>bank', 'bank>payments', 'payments>checkout', 'bank>payments#2']
  for (const layout of ['wide', 'compact']) {
    const drawn = draw(scene, layout)
    assert.deepEqual(all(drawn, 'data-node'), ['checkout', 'payments', 'bank'], layout)
    assert.deepEqual(all(drawn, 'data-route'), sent, layout)
    assert.deepEqual(all(drawn, 'data-terminal'), sent, layout)
    assert.deepEqual(all(drawn, 'aria-hidden'), [], layout)
  }
})

test('each message has its text above its line, at the same size in both drawings', () => {
  const placed = (layout) => spoken(draw(scene, layout)).map(({ text, x, y, size }) => [text, x, y, size])
  assert.deepEqual(placed('wide'), [
    ['Pay for order', 236, 110, 13],
    ['Charge $42', 484, 160, 13],
    ['Approved', 484, 210, 13],
    ['Paid', 236, 260, 13],
    ['Declined', 484, 310, 13],
  ])
  assert.deepEqual(placed('compact'), [
    ['Pay for order', 108, 96, 13],
    ['Charge $42', 218, 142, 13],
    ['Approved', 218, 188, 13],
    ['Paid', 108, 234, 13],
    ['Declined', 218, 280, 13],
  ])
})

test('a line runs down from each participant to the bottom', () => {
  const lifelines = draw(scene)
    .filter((e) => e.get('stroke') === '#7b8983' && e.get('stroke-width') === '1.25')
    .map(corners)
  assert.deepEqual(lifelines, [[[112, 62], [112, 346]], [[360, 62], [360, 346]], [[608, 62], [608, 346]]])
})

test('forty messages each keep their own line, and the names below them are only for the eye', () => {
  const messages = Array.from({ length: 40 }, (_, i) => pay({ label: 'Order ' + (i + 1) }))
  const keys = messages.map((_, i) => 'checkout>payments' + (i ? '#' + (i + 1) : ''))
  for (const layout of ['wide', 'compact']) {
    const drawn = draw(talk(messages), layout)
    assert.deepEqual(all(drawn, 'data-route'), keys)
    assert.deepEqual(all(drawn, 'data-terminal'), keys)
    assert.deepEqual(spoken(drawn).map(({ text }) => text), messages.map(({ label }) => label))
    assert.deepEqual(all(drawn, 'data-node'), ['checkout', 'payments', 'bank'])

    const repeated = texts(drawn).filter((e) => e.get('aria-hidden') === 'true')
    assert.equal(repeated.map(({ text }) => text).join(' '), 'Checkout Payments Card provider', layout)
    assert.equal(
      names(drawn)
        .map(({ text }) => text)
        .join(' '),
      'Checkout Payments Card provider',
      layout,
    )
    const last = spoken(drawn).at(-1).y
    assert.ok(repeated.every(({ y }) => y > last), layout)
    const targets = drawn.filter((e) => e.get('aria-hidden') === 'true')
    for (const name of ['data-node', 'data-route', 'data-terminal'])
      assert.ok(targets.every((e) => e.get(name) === undefined), layout + ' ' + name)
  }
})

const ends = [
  ['an ordinary message', undefined, [], ['arrow']],
  ['a line without a head', { from: 'none', to: 'none' }, [], []],
  ['an open head', { from: 'none', to: 'open' }, [], ['open']],
  ['a cross', { from: 'none', to: 'cross' }, [], ['cross']],
  ['the upper half of a head', { from: 'none', to: 'half-top' }, [], ['half-top']],
  ['the lower half of a head', { from: 'none', to: 'half-bottom' }, [], ['half-bottom']],
  ['a two-way message', { from: 'arrow', to: 'arrow' }, ['arrow'], ['arrow']],
]
for (const [name, written, atFrom, atTo] of ends)
  test(name + ' has the right mark at each participant', () => {
    const drawn = draw(talk([pay(written && { ends: written })]))
    const found = [[112, 120], [360, 120]].map((point) => marks(drawn, 'checkout>payments', point))
    assert.deepEqual(found, [atFrom, atTo])
  })

test('a message to itself loops out to the right and comes back', () => {
  const drawn = draw(talk([say('payments', 'payments', 'Check the total')]))
  const loop = corners(lineOf(drawn, 'payments>payments'))
  const range = (axis) =>
    [Math.min, Math.max].map((pick) => Math.round(pick(...loop.map((point) => point[axis]))))
  assert.deepEqual([range(0), range(1)], [[360, 390], [112, 134]])
  assert.deepEqual(marks(drawn, 'payments>payments', [360, 134]), ['arrow'])
  assert.deepEqual(spoken(drawn).map(({ text, x, y }) => [text, x, y]), [['Check the total', 450, 127]])
})

test('a reply is a dotted line, and nothing else is', () => {
  const drawn = draw(scene)
  const look = (key) => ['stroke-width', 'stroke-dasharray'].map((name) => lineOf(drawn, key).get(name))
  assert.deepEqual(look('payments>bank'), ['1.5', undefined])
  assert.deepEqual(look('bank>payments'), ['1.5', '4 5'])
})

const queue = { ...payments, kind: 'queue' }
const colors = [
  ['an open end', pay({ ends: { from: 'none', to: 'open' } }), pink],
  ['a dotted line with an open end', pay({ style: 'dotted', ends: { from: 'none', to: 'open' } }), pink],
  ['an open end both ways', pay({ ends: { from: 'open', to: 'open' } }), ordinary],
  ['a cross', pay({ ends: { from: 'none', to: 'cross' } }), ordinary],
  ['a reply to a queue', pay({ style: 'dotted' }), ordinary, queue],
]
for (const [name, message, color, other = payments] of colors)
  test(`${name} is ${color === pink ? 'pink, because nobody waits' : 'ordinary ink'}`, () => {
    assert.deepEqual(inks(draw(talk([message], [checkout, other, bank])), 'checkout>payments'), [color])
  })

const reply = say('payments', 'checkout', 'Paid', { style: 'dotted' })
const forget = say('payments', 'bank', 'Email a receipt', { ends: { from: 'none', to: 'open' } })
test('the legend names replies and messages nobody waits for only when there are some', () => {
  const words = (messages) => legend(draw(talk(messages))).map(({ text }) => text)
  assert.deepEqual(words([pay(), reply]), ['message', 'reply'])
  assert.deepEqual(words([pay(), reply, forget]), ['message', 'reply', 'without waiting'])
  assert.deepEqual(words([pay(), forget]), ['message', 'without waiting'])
  const cross = say('payments', 'bank', 'Cancel', { ends: { from: 'none', to: 'cross' } })
  assert.deepEqual(words([pay(), reply, cross]), ['message', 'reply'])
})

test('participants without messages draw their names and lines, with no legend and no room for one', () => {
  const quiet = talk([])
  const drawn = draw(quiet)
  assert.deepEqual(names(drawn).map(({ text }) => text), ['Checkout', 'Payments', 'Card provider'])
  assert.deepEqual(legend(drawn), [])
  assert.equal(Number(drawn[0].own.height), quiet.layouts.wide.height)
})

const store = { ...bank, label: 'Orders', shape: 'cylinder' }
test('the legend wraps to a phone', () => {
  const drawn = draw(talk([pay(), reply, forget], [checkout, queue, store]), 'compact')
  const room = { message: 56, reply: 34, 'without waiting': 96, 'keeps data': 70, 'background work': 106 }
  const entries = legend(drawn)
  for (const word of Object.keys(room))
    assert.ok(entries.some(({ text }) => text === word), word)
  for (const { text, x } of entries) assert.ok(x >= 40 && x + (room[text] ?? 0) <= 328, text + ' at ' + x)
  assert.ok(new Set(entries.map(({ y }) => y)).size > 1)
  assert.ok(Number(drawn[0].own.height) >= Math.max(...entries.map(({ y }) => y)))
})

test('names are smaller on a phone, and no text is too small to read', () => {
  const sizes = (layout) => names(draw(scene, layout)).map(({ text, size }) => [text, size])
  assert.deepEqual(sizes('wide'), [['Checkout', 15], ['Payments', 15], ['Card provider', 15]])
  assert.deepEqual(sizes('compact'), [['Checkout', 13], ['Payments', 13], ['Card', 13], ['provider', 13]])
  const numbered = talk([pay({ number: '1' }), reply, forget])
  assert.ok(texts(draw(numbered, 'compact')).every(({ size }) => size >= 12))
})

test('a store keeps its color, which slips out less on a phone', () => {
  const slip = (layout) => {
    const box = { wide: { x: 528, y: 14 }, compact: { x: 223, y: 2 } }[layout]
    const drawn = draw(talk([pay()], [checkout, payments, store]), layout)
    const color = drawn.find((e) => e.get('data-node') === 'bank' && e.own.fill === '#8fdfe6')
    return [color.x - box.x, color.y - box.y]
  }
  assert.deepEqual([slip('wide'), slip('compact')], [[6, 6], [5, 5]])
})

test('a person has an icon and a plain service has none', () => {
  const people = [{ ...checkout, kind: 'person' }, payments, bank]
  for (const layout of ['wide', 'compact']) {
    const icons = draw(talk([pay()], people), layout).filter((e) =>
      e.own.d?.startsWith('M8 1.5a3 3 0 1 1 0 6'),
    )
    assert.deepEqual(icons.map((e) => e.get('data-node')), ['checkout'], layout)
  }
})

test('a number comes before the first line of the text', () => {
  const drawn = draw(talk([pay({ number: '7', lines: ['Pay for', 'order'] }), reply]))
  assert.deepEqual(
    spoken(drawn).map(({ text, x, y }) => [text, x, y]),
    [['7  Pay for', 236, 94], ['order', 236, 110], ['Paid', 236, 160]],
  )
})

const crowd = ['Customer', 'Shop', 'Orders', 'Warehouse', 'Stock', 'Printer', 'Card provider'].map(
  (label, i) => ({
    ...checkout,
    id: 'p' + i,
    label,
    ...(label === 'Card provider' && { short: ['Card', 'provider'] }),
    ...(label === 'Shop' && { kind: 'client' }),
    ...(label === 'Warehouse' && { kind: 'queue', above: true }),
  }),
)
const far = talk(
  [say('p1', 'p6', 'Charge'), say('p6', 'p1', 'Approved', { style: 'dotted' }), say('p1', 'p2', 'Save')],
  crowd,
)
far.layouts.compact.sequence.far = [
  { key: 'p1>p6', x: 166, y: 124, lines: ['to Card provider'] },
  { key: 'p6>p1', x: 166, y: 170, lines: ['from Card', 'provider'] },
]

test('where a phone scrolls, a long message names the end that may be out of sight', () => {
  const said = spoken(draw(far, 'compact')).map(({ text, y }) => [text, y])
  const byRow = said.sort(([, a], [, b]) => a - b)
  assert.deepEqual(byRow, [
    ['Charge', 96],
    ['to Card provider', 124],
    ['Approved', 142],
    ['from Card', 170],
    ['provider', 186],
    ['Save', 188],
  ])
  assert.deepEqual(spoken(draw(far)).map(({ text }) => text), ['Charge', 'Approved', 'Save'])
})

test('the text version lists messages in order, each with its number if it has one', () => {
  const messages = [
    pay({ number: '10' }),
    say('payments', 'payments', 'Check the total', { number: '15' }),
    say('payments', 'bank', 'Sync', { ends: { from: 'arrow', to: 'arrow' } }),
    say('bank', 'payments', '', { style: 'dotted', number: '20' }),
  ]
  const talked = talk(messages)
  const html = value(renderFigure(talked, { instanceId: 'pay' }))
  const page = html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, '\n')
  const image = draw(talked).find(({ tag }) => tag === 'desc').text
  const lines = [
    ['10', 'Checkout → Payments: Pay for order'],
    ['15', 'Payments → Payments: Check the total'],
    [undefined, 'Payments ↔ Card provider: Sync'],
    ['20', 'Card provider → Payments(?!:)'],
  ]
  for (const text of [page, image]) {
    const found = lines.map(([, line]) => new RegExp('(?:(\\d+)\\W{1,3})?' + line).exec(text))
    assert.ok(found.every(Boolean), text)
    assert.deepEqual(found.map(([, number]) => number), lines.map(([number]) => number))
    assert.deepEqual(found, found.toSorted((a, b) => a.index - b.index))
  }
})

test("the author's title and description for screen readers reach the image and the figure", () => {
  const accessible = { title: 'How a card is charged', description: 'The bank answers before the shop does.' }
  const labeled = { ...scene, title: 'Payments', accessible }
  const drawn = draw(labeled)
  assert.equal(drawn.find(({ tag }) => tag === 'title').text, accessible.title)
  assert.ok(drawn.find(({ tag }) => tag === 'desc').text.includes(accessible.description))
  const html = value(renderFigure(labeled, { instanceId: 'pay' }))
  assert.match(html, /aria-label="How a card is charged"/)
  assert.doesNotMatch(html, /System diagram/)
  assert.ok(html.includes(accessible.description))
  assert.match(html, /<figcaption><strong>Payments</)
})

const written = [
  ['markup', '<b>"Fish" & chips</b>'],
  ['text that looks like an entity', 'a &lt; b &#59; c'],
  ['right to left text', 'שלם על ההזמנה'],
]
for (const [name, words] of written)
  test(name + ' is drawn and read as it was written', () => {
    const hostile = talk([pay({ label: words })], [{ ...checkout, label: words }, payments, bank])
    hostile.accessible = { title: words, description: words }
    for (const layout of ['wide', 'compact']) {
      const drawn = draw(hostile, layout)
      assert.deepEqual(spoken(drawn).map(({ text }) => text), [words])
      assert.equal(names(drawn)[0].text, words)
      assert.equal(drawn.find(({ tag }) => tag === 'title').text, words)
    }
    const html = value(renderFigure(hostile, { instanceId: 'pay' }))
    assert.doesNotMatch(html, /<b>/)
    assert.ok(plainText(html.replace(/<svg[\s\S]*?<\/svg>/g, '')).includes(`${words} → Payments: ${words}`))
  })

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser
before(async () => (browser = await chromium.launch()))
after(() => browser?.close())
/** The figure in a phone's column, on a page that reads in one direction. */
async function open(t, diagram, dir = 'ltr') {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  t.after(() => page.close())
  const figure = value(renderFigure(diagram, { instanceId: 'pay', theme: 'light' }))
  await page.setContent(
    `<html dir="${dir}"><style>body{margin:0 16px}${css}</style><body>${figure}</body></html>`,
  )
  return page
}

for (const dir of ['ltr', 'rtl'])
  test(`the legend stays in sight while a wide conversation scrolls on a ${dir} page`, async (t) => {
    // Published for a 480 px column, both drawings are the scrolling one.
    const both = { ...far, layouts: { ...far.layouts, wide: far.layouts.compact } }
    const page = await open(t, both, dir)
    const seen = await page.evaluate(() => {
      const moved = [...document.querySelectorAll('*')].filter((e) => {
        e.scrollLeft = getComputedStyle(e).direction === 'rtl' ? -9999 : 9999
        return e.scrollLeft
      })
      const words = [...document.querySelectorAll('text')].filter((e) =>
        ['message', 'reply'].includes(e.textContent),
      )
      const shown = words
        .map((e) => [e.textContent, e.getBoundingClientRect()])
        .filter(([, rect]) => rect.width)
      return {
        moved: moved.length,
        words: shown.map(([word, { left, right }]) => [word, left >= 0 && right <= 360]),
      }
  })
  assert.deepEqual(seen, { moved: 1, words: [['message', true], ['reply', true]] })
  })

for (const dir of ['ltr', 'rtl'])
  test(`on a ${dir} page, small names stay inside their boxes and clear of their icons`, async (t) => {
    const page = await open(t, far, dir)
    const boxes = far.layouts.compact.boxes.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }))
    const wrong = await page.evaluate((boxes) => {
      const icons = ['M1 2.5H15V13.5H1Z', 'M1 3H15 M1 8H11']
      return boxes.flatMap(({ id, x, y, w, h }) => {
        const part = [...document.querySelectorAll(`[data-node="${id}"]`)].find(
          (e) => e.getBoundingClientRect().width,
        )
        const origin = new DOMPoint(x, y).matrixTransform(part.ownerSVGElement.getScreenCTM())
        const inside = (r) =>
          r.left >= origin.x &&
          r.right <= origin.x + w &&
          r.top >= origin.y - 1 &&
          r.bottom <= origin.y + h + 1
        const apart = (a, b) =>
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 4 || b.bottom <= a.top + 4
        const name = [...part.querySelectorAll('text')].map((e) => e.getBoundingClientRect())
        const icon = [...part.querySelectorAll('path')].filter((e) =>
          icons.some((d) => e.getAttribute('d').startsWith(d)),
        )
        const drawn = icon.map((e) => e.getBoundingClientRect())
        const fine = [...name, ...drawn].every(inside) && name.every((a) => drawn.every((b) => apart(a, b)))
        const expected = ['p1', 'p3'].includes(id) ? 1 : 0
        return fine && name.length && icon.length === expected ? [] : [id]
      })
    }, boxes)
    assert.deepEqual(wrong, [])
  })
