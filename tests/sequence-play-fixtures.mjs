/**
 * research-archive:mocks/032/sequence-checkout.html as a story: Payments asks the bank, waits, and hears back. A view with both of
 * its layouts, every number written by hand from the mock, so drawing and playing don't need the compiler.
 */
import { phone as plainPhone, view as plainView, wide as plainWide } from './sequence-fixtures.mjs'

const reason = 'For the bank’s answer'

/** The same diagram in Mermaid. */
export const source = `sequenceDiagram
  %%@relay 1
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider

  %%@step charge "Payments asks the bank to charge the card"
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  %%@state payments waiting "${reason}"

  %%@step answer "The bank approves, and checkout can finish"
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
    %%@state payments done
  else Declined
    bank-->>payments: Declined
  end
`

const [pay, charge, approved, paid, declined] = plainView.sequence.items
const waiting = { type: 'state', key: 'item-4', part: 'payments', state: 'waiting', detail: reason }
const done = { type: 'state', key: 'item-5', part: 'payments', state: 'done', detail: '' }

const idle = { state: 'idle', detail: '', owner: null }
const facts = (payments) => ({ checkout: idle, payments: { ...idle, ...payments }, bank: idle })
const sent = (from, to, key) => ({ from, to, key, reverse: false, label: '', tone: '', length: 1 })
const phase = (depart, transfer, state) => ({
  depart,
  arrive: depart + 700,
  transfers: [transfer],
  writes: state ? [['payments', 'state', state.state, state.detail]] : [],
  ...(state && { states: [state.key] }),
})

/** Nobody chose a moment for the still, so it shows the whole conversation. */
export const story = {
  whole: true,
  total: 6400,
  poster: 1400,
  steps: [
    {
      id: 'charge',
      caption: 'Payments asks the bank to charge the card',
      start: 0,
      settleAt: 1400,
      end: 3200,
      checkpoint: facts(),
      timed: [
        phase(0, sent('checkout', 'payments', 'checkout>payments')),
        phase(700, sent('payments', 'bank', 'payments>bank'), waiting),
      ],
    },
    {
      id: 'answer',
      caption: 'The bank approves, and checkout can finish',
      start: 3200,
      settleAt: 4600,
      end: 6400,
      checkpoint: facts({ state: 'waiting', detail: reason }),
      timed: [
        phase(3200, sent('bank', 'payments', 'bank>payments')),
        phase(3900, sent('payments', 'checkout', 'payments>checkout'), done),
      ],
    },
  ],
}

/** What the source means, before anything is placed. */
export const view = {
  ...plainView,
  nodes: plainView.nodes.map((node) =>
    node.id === 'payments' ? { ...node, status: true } : node,
  ),
  story,
  sequence: {
    items: [
      pay,
      charge,
      waiting,
      {
        type: 'block',
        key: 'item-1',
        kind: 'alt',
        branches: [
          { key: 'item-2', text: 'Approved', taken: true, items: [approved, paid, done] },
          { key: 'item-3', text: 'Declined', taken: false, items: [declined] },
        ],
      },
    ],
  },
}

const frame = (id, x, y, w, h, text) => ({
  id, x, y, w, h, level: 0, heading: { x: x + 14, y: y + 21, lines: [text] },
})
const label = (id, x, y, w, text) => ({ id, x, y, w, h: 26, lines: [text] })

function placed(layout, height, ys, { states, frames, rows }) {
  return {
    ...layout,
    height,
    routes: layout.routes.map((route, i) => ({
      ...route,
      points: route.points.map(({ x }) => ({ x, y: ys[i] })),
      label: { ...route.label, y: ys[i] - 10 },
    })),
    sequence: { ...layout.sequence, states, frames, rows },
  }
}

const taller = plainWide.boxes.map((box) => (box.id === 'payments' ? { ...box, h: 72, detailY: 72 } : box))
const wideLines = plainWide.sequence.lines.map((line) => ({
  ...line, top: line.part === 'payments' ? 86 : 62, bottom: 582,
}))

/** The name of Payments leaves room for its state, and a label sits 12 px under the message it follows. */
export const wide = placed(
  { ...plainWide, boxes: taller, sequence: { ...plainWide.sequence, lines: wideLines } },
  582,
  [144, 194, 328, 378, 530],
  {
    states: [label('item-4', 245, 206, 230, 'Waiting · ' + reason), label('item-5', 324, 390, 72, 'Done')],
    frames: [frame('item-2', 38, 256, 644, 182, 'Approved'), frame('item-3', 38, 458, 644, 92, 'Declined')],
    rows: [],
  },
)

const phoneLines = plainPhone.sequence.lines.map((line) => ({ ...line, bottom: 528 }))

/** Names stay small. During play they are pinned above the rows of the step, with the state in them. */
export const phone = placed(
  { ...plainPhone, sequence: { ...plainPhone.sequence, lines: phoneLines } },
  528,
  [106, 152, 282, 328, 476],
  {
    states: [label('item-4', 48, 164, 230, 'Waiting · ' + reason), label('item-5', 127, 340, 72, 'Done')],
    frames: [frame('item-2', 1, 214, 320, 174, 'Approved'), frame('item-3', 1, 408, 320, 88, 'Declined')],
    rows: [
      { step: 'charge', top: 64, bottom: 210 },
      { step: 'answer', top: 194, bottom: 528 },
    ],
  },
)

/** The prepared diagram, as a published page carries it. */
export const scene = {
  ...view,
  version: 1,
  metrics: 'system-1',
  layouts: { wide, compact: phone },
  focus: [
    { nodes: ['checkout', 'payments', 'bank'], routes: ['checkout>payments', 'payments>bank'], steps: ['charge'] },
    { nodes: ['checkout', 'payments', 'bank'], routes: ['bank>payments', 'payments>checkout'], steps: ['answer'] },
  ],
  transcript: [
    {
      id: 'charge',
      caption: 'Payments asks the bank to charge the card',
      events: [
        'Checkout → Payments · Pay for order · Delivered',
        'Payments → Card provider · Charge $42 · Delivered',
        'Payments — waiting · ' + reason,
      ],
      outcome: 'Payments — waiting, ' + reason,
    },
    {
      id: 'answer',
      caption: 'The bank approves, and checkout can finish',
      events: [
        'Card provider → Payments · Approved · Delivered',
        'Payments → Checkout · Paid · Delivered',
        'Payments — done',
      ],
      outcome: 'Payments — done',
    },
  ],
}

const spoken = ['Ask', 'Answer']

/**
 * A story made from messages: two participants who take turns, one message in each step.
 *
 * @param count - How many messages, up to 60.
 */
export function automaticScene(count) {
  const nodes = plainView.nodes.slice(0, 2)
  const ids = Array.from({ length: count }, (_, i) => {
    const pair = i % 2 ? 'payments>checkout' : 'checkout>payments'
    const turn = Math.floor(i / 2) + 1
    return turn > 1 ? pair + '#' + turn : pair
  })
  const ends = (i) => (i % 2 ? ['payments', 'checkout'] : ['checkout', 'payments'])
  const names = { checkout: 'Checkout', payments: 'Payments' }
  const words = (i) => spoken[i % 2] + ' ' + (i + 1)
  const caption = (i) => ends(i).map((id) => names[id]).join(' to ') + ': ' + words(i)
  const line = { checkout: idle, payments: idle }
  const steps = ids.map((key, i) => ({
    id: 'message-' + (i + 1),
    caption: caption(i),
    start: i * 1800,
    settleAt: i * 1800 + 700,
    end: (i + 1) * 1800,
    checkpoint: line,
    timed: [{ depart: i * 1800, arrive: i * 1800 + 700, transfers: [sent(...ends(i), key)], writes: [] }],
  }))
  const drawn = (layout, first, pitch, phoneRows) => {
    const height = first + pitch * (count - 1) + 26
    const [from, to] = layout.sequence.lines.map(({ x }) => x)
    const y = (i) => first + pitch * i
    return {
      ...layout,
      height,
      boxes: layout.boxes.slice(0, 2),
      routes: ids.map((key, i) => ({
        key,
        points: (i % 2 ? [to, from] : [from, to]).map((x) => ({ x, y: y(i) })),
        label: { x: (from + to) / 2, y: y(i) - 10 },
        distances: [0, to - from],
      })),
      sequence: {
        ...layout.sequence,
        lines: layout.sequence.lines.slice(0, 2).map((line) => ({ ...line, bottom: height })),
        rows: phoneRows ? steps.map(({ id }, i) => ({ step: id, top: y(i) - 42, bottom: y(i) + (i === count - 1 ? 26 : 20) })) : [],
      },
    }
  }
  return {
    ...scene,
    nodes,
    edges: ids.map((id, i) => ({
      ...plainView.edges[0], id, from: ends(i)[0], to: ends(i)[1], label: words(i),
    })),
    story: { automatic: true, whole: true, total: count * 1800, poster: 700, steps },
    sequence: { items: ids.map((key) => ({ type: 'message', key })) },
    layouts: { wide: drawn(plainWide, 120, 50, false), compact: drawn(plainPhone, 106, 46, true) },
    focus: ids.map((key, i) => ({ nodes: ['checkout', 'payments'], routes: [key], steps: ['message-' + (i + 1)] })),
    transcript: steps.map(({ id, caption }, i) => ({
      id,
      caption,
      events: [ends(i).map((end) => names[end]).join(' → ') + ' · ' + words(i) + ' · Delivered'],
      outcome: '',
    })),
  }
}
