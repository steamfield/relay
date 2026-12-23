/**
 * Groups in groups, and a link and a send that end on a group, as a finished diagram with both layouts.
 * Every number is written by hand from mocks/032/flowchart-groups.html, so drawing and the published format
 * are tested without the layout.
 */
const part = (id, label, group) => ({
  id,
  label,
  shape: 'square',
  group,
  kind: 'service',
  subtitle: '',
  rows: [],
  outside: false,
  inside: null,
  status: false,
  owners: [],
  details: [],
})
const link = (from, to) => ({
  id: from + '>' + to,
  from,
  to,
  label: '',
  style: 'solid',
  weight: 'normal',
  heavy: false,
})
const box = (id, x, y, w, line) => ({
  id,
  x,
  y,
  w,
  h: 48,
  titleY: 29,
  lines: [line],
  subtitle: [],
  detailY: 48,
  details: [],
  rows: [],
})
const route = (key, a, b, length, messages) => ({
  key,
  points: [
    { x: a[0], y: a[1] },
    { x: b[0], y: b[1] },
  ],
  label: null,
  ...(messages && { messages }),
  distances: [0, length],
})
const note = (x, y) => [{ x, y, step: 'order', lines: ['Order'], width: 40 }]
const idle = { state: 'idle', detail: '', owner: null }

/** The same diagram in Mermaid. */
export const source = `flowchart LR
  shop[Shop] --> backend
  subgraph backend[Backend]
    api[API]
    subgraph data[Data]
      orders[Orders] --> cache[Cache]
    end
    api --> data
  end
%%@relay 1
%%@step order "The shop sends an order"
%%@send shop -> backend "Order"
`

export const wide = {
  width: 736,
  height: 280,
  solves: 1,
  boxes: [
    box('shop', 32, 98, 160, 'Shop'),
    box('api', 284, 98, 140, 'API'),
    box('orders', 500, 92, 172, 'Orders'),
    box('cache', 500, 172, 172, 'Cache'),
  ],
  groups: [
    { id: 'backend', x: 260, y: 12, w: 460, h: 256, headingX: 272, headingY: 33, headingWidth: 57 },
    { id: 'data', x: 476, y: 52, w: 220, h: 192, headingX: 488, headingY: 73, headingWidth: 32 },
  ],
  routes: [
    route('shop>backend', [192, 122], [260, 122], 68, note(226, 112)),
    route('orders>cache', [586, 140], [586, 172], 32),
    route('api>data', [424, 122], [476, 122], 52),
  ],
}

/** 328 px, one column. */
export const phone = {
  width: 328,
  height: 424,
  solves: 0,
  boxes: [
    box('shop', 84, 12, 160, 'Shop'),
    box('api', 84, 140, 160, 'API'),
    box('orders', 84, 268, 160, 'Orders'),
    box('cache', 84, 348, 160, 'Cache'),
  ],
  groups: [
    { id: 'backend', x: 6, y: 100, w: 316, h: 312, headingX: 18, headingY: 121, headingWidth: 57 },
    { id: 'data', x: 14, y: 228, w: 300, h: 176, headingX: 26, headingY: 249, headingWidth: 32 },
  ],
  routes: [
    route('shop>backend', [164, 60], [164, 100], 40, note(200, 84)),
    route('orders>cache', [164, 316], [164, 348], 32),
    route('api>data', [164, 188], [164, 228], 40),
  ],
}

export const scene = {
  version: 1,
  metrics: 'system-1',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'LR',
  nodes: [
    part('shop', 'Shop', null),
    part('api', 'API', 'backend'),
    part('orders', 'Orders', 'data'),
    part('cache', 'Cache', 'data'),
  ],
  edges: [link('shop', 'backend'), link('orders', 'cache'), link('api', 'data')],
  groups: [
    { id: 'backend', label: 'Backend', nodes: ['api'], inside: null },
    { id: 'data', label: 'Data', nodes: ['orders', 'cache'], parent: 'backend', inside: null },
  ],
  story: {
    total: 3200,
    poster: 700,
    steps: [
      {
        id: 'order',
        caption: 'The shop sends an order',
        start: 0,
        settleAt: 700,
        end: 3200,
        checkpoint: { shop: idle, api: idle, orders: idle, cache: idle },
        timed: [
          {
            depart: 0,
            arrive: 700,
            transfers: [
              { from: 'shop', to: 'backend', key: 'shop>backend', reverse: false, label: 'Order', tone: '', length: 1 },
            ],
            writes: [],
          },
        ],
      },
    ],
  },
  layouts: { wide, compact: phone },
  focus: [
    {
      nodes: ['shop', 'api', 'orders', 'cache'],
      routes: ['shop>backend', 'orders>cache', 'api>data'],
      steps: ['order'],
    },
  ],
  transcript: [
    {
      id: 'order',
      caption: 'The shop sends an order',
      events: ['Shop → Backend · Order · Delivered'],
      outcome: '',
    },
  ],
}
