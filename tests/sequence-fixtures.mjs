/**
 * The messages of research-archive:mocks/032/sequence-still.html without its blocks, as a view with both of its layouts.
 * Every number is written by hand from the mock, so layout, drawing and the published format are each
 * tested without the others.
 */
const part = (id, label) => ({
  id,
  label,
  shape: 'square',
  group: null,
  kind: 'service',
  subtitle: '',
  rows: [],
  outside: false,
  inside: null,
  status: false,
  owners: [],
  details: [],
})
const message = (id, from, to, label, style) => ({
  id,
  from,
  to,
  label,
  style,
  weight: 'normal',
  heavy: false,
})
const box = (id, x, y, w, h, titleY, lines) => ({
  id,
  x,
  y,
  w,
  h,
  titleY,
  lines,
  subtitle: [],
  detailY: h,
  details: [],
  rows: [],
})
const route = (key, from, to, y, middle, length) => ({
  key,
  points: [
    { x: from, y },
    { x: to, y },
  ],
  label: { x: middle, y: y - 10 },
  distances: [0, length],
})

/** The same diagram in Mermaid. */
export const source = `sequenceDiagram
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  bank-->>payments: Approved
  payments-->>checkout: Paid
  bank-->>payments: Declined
`

/** What the source means, before anything is placed. */
export const view = {
  type: 'sequence',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'TB',
  nodes: [part('checkout', 'Checkout'), part('payments', 'Payments'), part('bank', 'Card provider')],
  edges: [
    message('checkout>payments', 'checkout', 'payments', 'Pay for order', 'solid'),
    message('payments>bank', 'payments', 'bank', 'Charge $42', 'solid'),
    message('bank>payments', 'bank', 'payments', 'Approved', 'dotted'),
    message('payments>checkout', 'payments', 'checkout', 'Paid', 'dotted'),
    message('bank>payments#2', 'bank', 'payments', 'Declined', 'dotted'),
  ],
  groups: [],
  story: null,
  sequence: {
    items: [
      { type: 'message', key: 'checkout>payments' },
      { type: 'message', key: 'payments>bank' },
      { type: 'message', key: 'bank>payments' },
      { type: 'message', key: 'payments>checkout' },
      { type: 'message', key: 'bank>payments#2' },
    ],
  },
}

/** Everything a sequence can have and this one doesn't. */
const nothing = { frames: [], grounds: [], notes: [], bars: [], states: [], rows: [] }

/** 720 px, which is also what three short names take in a wider column. */
export const wide = {
  width: 720,
  height: 346,
  solves: 0,
  boxes: [
    box('checkout', 32, 14, 160, 48, 29, ['Checkout']),
    box('payments', 280, 14, 160, 48, 29, ['Payments']),
    box('bank', 528, 14, 160, 48, 29, ['Card provider']),
  ],
  groups: [],
  routes: [
    route('checkout>payments', 112, 360, 120, 236, 248),
    route('payments>bank', 360, 608, 170, 484, 248),
    route('bank>payments', 608, 360, 220, 484, 248),
    route('payments>checkout', 360, 112, 270, 236, 248),
    route('bank>payments#2', 608, 360, 320, 484, 248),
  ],
  sequence: {
    lines: [
      { part: 'checkout', x: 112, top: 62, bottom: 346 },
      { part: 'payments', x: 360, top: 62, bottom: 346 },
      { part: 'bank', x: 608, top: 62, bottom: 346 },
    ],
    ...nothing,
  },
}

/** 328 px. The last name keeps 5 px on its right for a color that slips out from under it. */
export const phone = {
  width: 328,
  height: 316,
  solves: 0,
  boxes: [
    box('checkout', 3, 2, 100, 46, 28, ['Checkout']),
    box('payments', 113, 2, 100, 46, 28, ['Payments']),
    box('bank', 223, 2, 100, 46, 20, ['Card', 'provider']),
  ],
  groups: [],
  routes: [
    route('checkout>payments', 53, 163, 106, 108, 110),
    route('payments>bank', 163, 273, 152, 218, 110),
    route('bank>payments', 273, 163, 198, 218, 110),
    route('payments>checkout', 163, 53, 244, 108, 110),
    route('bank>payments#2', 273, 163, 290, 218, 110),
  ],
  sequence: {
    names: 'row',
    lines: [
      { part: 'checkout', x: 53, top: 48, bottom: 316 },
      { part: 'payments', x: 163, top: 48, bottom: 316 },
      { part: 'bank', x: 273, top: 48, bottom: 316 },
    ],
    ...nothing,
  },
}

/** The prepared diagram, as a published page carries it. */
export const scene = {
  ...view,
  version: 1,
  metrics: 'system-1',
  layouts: { wide, compact: phone },
  focus: [],
  transcript: [],
}
