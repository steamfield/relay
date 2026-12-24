/**
 * research-archive:mocks/032/state-regions.html: an order that is paid and packed at once, and then in two states at once. The
 * drawings have the mock's own numbers, so they are for tests of drawing and of the published format.
 */
const node = (id, label, group = null, extra) => ({
  id,
  label,
  shape: 'round',
  group,
  kind: 'service',
  subtitle: '',
  rows: [],
  outside: false,
  inside: null,
  status: false,
  owners: [],
  details: [],
  ...extra,
})
const link = (from, to, label = '') => ({
  id: from + '>' + to,
  from,
  to,
  label,
  style: 'solid',
  weight: 'normal',
  heavy: false,
})

/** The same diagram in Mermaid. */
export const source = `stateDiagram-v2
  direction LR
  placed : Placed
  charging : Charging
  packing : Packing
  moving : On its way
  door : At the door
  due : Invoice due
  sent : Invoice sent
  refunded : Refunded
  delivered : Delivered
  state check <<choice>>
  state split <<fork>>
  state meet <<join>>
  [*] --> placed
  placed --> check
  check --> split : in stock
  check --> refunded : sold out
  split --> charging
  split --> packing
  charging --> meet
  packing --> meet
  meet --> Shipping
  state Shipping {
    [*] --> moving
    moving --> door
    --
    [*] --> due
    due --> sent
  }
  Shipping --> delivered : arrives
  delivered --> [*]
  refunded --> [*]
  note right of placed : Can still be cancelled for free
  note right of delivered : Can be returned for 30 days
`

const [first, second] = ['Shipping region 1', 'Shipping region 2']

/** What the source means, before anything is placed. */
export const view = {
  type: 'state',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'LR',
  nodes: [
    node('placed', 'Placed'),
    node('charging', 'Charging'),
    node('packing', 'Packing'),
    node('moving', 'On its way', first),
    node('door', 'At the door', first),
    node('due', 'Invoice due', second),
    node('sent', 'Invoice sent', second),
    node('refunded', 'Refunded'),
    node('delivered', 'Delivered'),
    node('check', 'Choice', null, { mark: 'choice', shape: 'diamond' }),
    node('split', 'Split', null, { mark: 'fork', shape: 'square' }),
    node('meet', 'Join', null, { mark: 'join', shape: 'square' }),
    node('start of diagram', 'Start', null, { mark: 'start', shape: 'circle' }),
    node('start of Shipping 1', 'Start', first, { mark: 'start', shape: 'circle' }),
    node('start of Shipping 2', 'Start', second, { mark: 'start', shape: 'circle' }),
    node('end of diagram', 'End', null, { mark: 'end', shape: 'circle' }),
    node('note 1', 'Can still be cancelled for free', null, { shape: 'note', attached: 'placed' }),
    node('note 2', 'Can be returned for 30 days', null, { shape: 'note', attached: 'delivered' }),
  ],
  edges: [
    link('start of diagram', 'placed'),
    link('placed', 'check'),
    link('check', 'split', 'in stock'),
    link('check', 'refunded', 'sold out'),
    link('split', 'charging'),
    link('split', 'packing'),
    link('charging', 'meet'),
    link('packing', 'meet'),
    link('meet', 'Shipping'),
    link('start of Shipping 1', 'moving'),
    link('moving', 'door'),
    link('start of Shipping 2', 'due'),
    link('due', 'sent'),
    link('Shipping', 'delivered', 'arrives'),
    link('delivered', 'end of diagram'),
    link('refunded', 'end of diagram'),
  ],
  groups: [
    { id: 'Shipping', label: 'Shipping', nodes: [], inside: null },
    {
      id: first,
      label: 'Together, 1 of 2',
      nodes: ['moving', 'door', 'start of Shipping 1'],
      parent: 'Shipping',
      region: { index: 1, count: 2 },
      inside: null,
    },
    {
      id: second,
      label: 'Together, 2 of 2',
      nodes: ['due', 'sent', 'start of Shipping 2'],
      parent: 'Shipping',
      region: { index: 2, count: 2 },
      inside: null,
    },
  ],
  story: null,
}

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
const state = (id, x, y, w) => box(id, x, y, w, 52, 31, [view.nodes.find((n) => n.id === id).label])
const mark = (id, x, y, w, h = w) => box(id, x, y, w, h, 0, [])
const note = (id, x, y, w, ...lines) => box(id, x, y, w, 16 + 18 * lines.length, 22, lines)
const region = (id, x, y, w, h) => ({ id, x, y, w, h, headingX: x + 12, headingY: y + 19, headingWidth: 106 })

/** A level or upright line through these corners. Distances run along it from its start. */
function route(key, corners, label = null) {
  let along = 0
  return {
    key,
    points: corners.map(([x, y]) => ({ x, y })),
    label: label && { x: label[0], y: label[1] },
    distances: corners.map(([x, y], i) => {
      const [fromX, fromY] = corners[i - 1] ?? [x, y]
      return (along += Math.abs(x - fromX) + Math.abs(y - fromY))
    }),
  }
}

export const wide = {
  width: 1088,
  height: 442,
  solves: 1,
  boxes: [
    state('placed', 56, 142, 132),
    state('charging', 340, 90, 144),
    state('packing', 340, 194, 144),
    state('moving', 624, 90, 164),
    state('door', 848, 90, 162),
    state('due', 624, 194, 164),
    state('sent', 848, 194, 162),
    state('refunded', 147, 340, 150),
    state('delivered', 785, 340, 150),
    mark('check', 207, 153, 30),
    mark('split', 309, 98, 6, 140),
    mark('meet', 509, 98, 6, 140),
    mark('start of diagram', 21, 161, 14),
    mark('start of Shipping 1', 585, 109, 14),
    mark('start of Shipping 2', 585, 213, 14),
    mark('end of diagram', 991, 357, 18),
    note('note 1', 56, 62, 136, 'Can still be', 'cancelled for free'),
    note('note 2', 590, 340, 134, 'Can be returned', 'for 30 days'),
  ],
  groups: [
    { id: 'Shipping', x: 560, y: 24, w: 476, h: 246, headingX: 572, headingY: 45, headingWidth: 60 },
    region(first, 572, 62, 452, 92),
    region(second, 572, 166, 452, 92),
  ],
  routes: [
    route('start of diagram>placed', [[35, 168], [56, 168]]),
    route('placed>check', [[188, 168], [207, 168]]),
    route('check>split', [[237, 168], [309, 168]], [269, 158]),
    route('check>refunded', [[222, 183], [222, 340]], [222, 264]),
    route('split>charging', [[315, 116], [340, 116]]),
    route('split>packing', [[315, 220], [340, 220]]),
    route('charging>meet', [[484, 116], [509, 116]]),
    route('packing>meet', [[484, 220], [509, 220]]),
    route('meet>Shipping', [[515, 168], [560, 168]]),
    route('start of Shipping 1>moving', [[599, 116], [624, 116]]),
    route('moving>door', [[788, 116], [848, 116]]),
    route('start of Shipping 2>due', [[599, 220], [624, 220]]),
    route('due>sent', [[788, 220], [848, 220]]),
    route('Shipping>delivered', [[860, 270], [860, 340]], [860, 312]),
    route('delivered>end of diagram', [[935, 366], [991, 366]]),
    route('refunded>end of diagram', [[222, 392], [222, 426], [1000, 426], [1000, 375]]),
  ],
}

export const phone = {
  width: 328,
  height: 996,
  solves: 0,
  boxes: [
    state('placed', 42, 44, 132),
    state('charging', 2, 234, 134),
    state('packing', 142, 234, 134),
    state('moving', 26, 452, 164),
    state('door', 26, 538, 164),
    state('due', 26, 678, 164),
    state('sent', 26, 764, 164),
    state('refunded', 184, 116, 142),
    state('delivered', 34, 892, 144),
    mark('check', 93, 127, 30),
    mark('split', 47, 204, 184, 6),
    mark('meet', 47, 314, 184, 6),
    mark('start of diagram', 101, 5, 14),
    mark('start of Shipping 1', 101, 415, 14),
    mark('start of Shipping 2', 101, 641, 14),
    mark('end of diagram', 99, 971, 18),
    note('note 1', 194, 28, 128, 'Can still be', 'cancelled for', 'free'),
    note('note 2', 194, 883, 98, 'Can be', 'returned for', '30 days'),
  ],
  groups: [
    { id: 'Shipping', x: 2, y: 356, w: 274, h: 484, headingX: 14, headingY: 377, headingWidth: 60 },
    region(first, 10, 390, 258, 214),
    region(second, 10, 616, 258, 214),
  ],
  routes: [
    route('start of diagram>placed', [[108, 19], [108, 44]]),
    route('placed>check', [[108, 96], [108, 127]]),
    route('check>split', [[108, 157], [108, 204]], [108, 180]),
    route('check>refunded', [[123, 142], [184, 142]], [149, 131]),
    route('split>charging', [[69, 210], [69, 234]]),
    route('split>packing', [[209, 210], [209, 234]]),
    route('charging>meet', [[69, 286], [69, 314]]),
    route('packing>meet', [[209, 286], [209, 314]]),
    route('meet>Shipping', [[108, 320], [108, 356]]),
    route('start of Shipping 1>moving', [[108, 429], [108, 452]]),
    route('moving>door', [[108, 504], [108, 538]]),
    route('start of Shipping 2>due', [[108, 655], [108, 678]]),
    route('due>sent', [[108, 730], [108, 764]]),
    route('Shipping>delivered', [[108, 840], [108, 892]], [108, 870]),
    route('delivered>end of diagram', [[108, 944], [108, 971]]),
    route('refunded>end of diagram', [[306, 168], [306, 980], [117, 980]]),
  ],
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
