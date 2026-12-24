/**
 * The first half of research-archive:mocks/032/state.html: an order that is paid, and then shipped or refunded. A view with
 * both of its layouts, every number written by hand from the mock. Layout has rules of its own to meet, so
 * the two drawings here are for tests of drawing and of the published format.
 */
const node = (id, label, group, extra) => ({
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
const link = (id, from, to, label = '') => ({
  id,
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
  packing : Packing
  refunded : Refunded
  state check <<choice>>
  [*] --> placed
  placed --> check : card approved
  check --> Shipping : in stock
  check --> refunded : sold out
  state Shipping {
    [*] --> packing
  }
  refunded --> [*]
`

/** What the source means, before anything is placed. Marks have IDs that nobody can write. */
export const view = {
  type: 'state',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'LR',
  nodes: [
    node('placed', 'Placed', null),
    node('packing', 'Packing', 'Shipping'),
    node('refunded', 'Refunded', null),
    node('check', 'Choice', null, { mark: 'choice', shape: 'diamond' }),
    node('start of diagram', 'Start', null, { mark: 'start', shape: 'circle' }),
    node('start of Shipping', 'Start', 'Shipping', { mark: 'start', shape: 'circle' }),
    node('end of diagram', 'End', null, { mark: 'end', shape: 'circle' }),
  ],
  edges: [
    link('start of diagram>placed', 'start of diagram', 'placed'),
    link('placed>check', 'placed', 'check', 'card approved'),
    link('check>Shipping', 'check', 'Shipping', 'in stock'),
    link('check>refunded', 'check', 'refunded', 'sold out'),
    link('start of Shipping>packing', 'start of Shipping', 'packing'),
    link('refunded>end of diagram', 'refunded', 'end of diagram'),
  ],
  groups: [{ id: 'Shipping', label: 'Shipping', nodes: ['packing', 'start of Shipping'], inside: null }],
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
const state = (id, x, y, w, name) => box(id, x, y, w, 52, 31, [name])
/** A mark has no text, so nothing is left of its name to draw. */
const mark = (id, x, y, size) => box(id, x, y, size, size, 0, [])

/** Distances are along the line, from its start. */
const route = (key, corners, distances, label = null) => ({
  key,
  points: corners.map(([x, y]) => ({ x, y })),
  label: label && { x: label[0], y: label[1] },
  distances,
})

export const wide = {
  width: 688,
  height: 296,
  solves: 1,
  boxes: [
    state('placed', 62, 84, 134, 'Placed'),
    state('packing', 476, 84, 142, 'Packing'),
    state('refunded', 252, 230, 150, 'Refunded'),
    mark('check', 312, 95, 30),
    mark('start of diagram', 21, 103, 14),
    mark('start of Shipping', 442, 103, 14),
    mark('end of diagram', 429, 247, 18),
  ],
  groups: [{ id: 'Shipping', x: 420, y: 34, w: 224, h: 134, headingX: 434, headingY: 57, headingWidth: 60 }],
  routes: [
    route('start of diagram>placed', [[35, 110], [62, 110]], [0, 27]),
    route('placed>check', [[196, 110], [312, 110]], [0, 116], [254, 100]),
    route('check>Shipping', [[342, 110], [420, 110]], [0, 78], [381, 100]),
    route('check>refunded', [[327, 125], [327, 230]], [0, 105], [327, 182]),
    route('start of Shipping>packing', [[456, 110], [476, 110]], [0, 20]),
    route('refunded>end of diagram', [[402, 256], [429, 256]], [0, 27]),
  ],
}

export const phone = {
  width: 328,
  height: 430,
  solves: 0,
  boxes: [
    state('placed', 25, 44, 150, 'Placed'),
    state('packing', 25, 305, 150, 'Packing'),
    state('refunded', 196, 153, 128, 'Refunded'),
    mark('check', 85, 164, 30),
    mark('start of diagram', 93, 5, 14),
    mark('start of Shipping', 93, 268, 14),
    mark('end of diagram', 91, 403, 18),
  ],
  groups: [{ id: 'Shipping', x: 2, y: 239, w: 250, h: 142, headingX: 16, headingY: 262, headingWidth: 60 }],
  routes: [
    route('start of diagram>placed', [[100, 19], [100, 44]], [0, 25]),
    route('placed>check', [[100, 96], [100, 164]], [0, 68], [100, 132]),
    route('check>Shipping', [[100, 194], [100, 239]], [0, 45], [100, 219]),
    route('check>refunded', [[115, 179], [196, 179]], [0, 81], [155, 170]),
    route('start of Shipping>packing', [[100, 282], [100, 305]], [0, 23]),
    route('refunded>end of diagram', [[288, 205], [288, 412], [109, 412]], [0, 207, 386]),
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
