/**
 * The code behind the shop's orders, from research-archive:mocks/032/class.html. A view with both of its layouts, with the places
 * taken by hand from the mock. Layout has rules of its own to meet, so the two drawings here are for tests of
 * drawing and of the published format.
 */

/** The same diagram in Mermaid. */
export const source = `classDiagram
  class OrderLine {
    -quantity: int
    -Money price
    +total() Money
  }
  class Order {
    -String number
    -Status status
    +add(line)
    +pay(method) Receipt
    +nextNumber()$ String
  }
  class PaymentMethod {
    <<interface>>
    +pay(amount)* Receipt
    +refund(amount)* Receipt
  }
  class Card {
    -String lastFour
    -Date expires
    +pay(amount) Receipt
    +refund(amount) Receipt
  }
  class Customer {
    +String name
    #String email
    +placeOrder() Order
  }
  class BusinessCustomer {
    -String taxNumber
    -Money creditLimit
    +placeOrder() Order
  }
  OrderLine "1..*" --* "1" Order
  Order ..> PaymentMethod
  Card ..|> PaymentMethod
  Customer "1" --> "0..*" Order : places
  Card "0..*" --o "1" Customer
  BusinessCustomer --|> Customer
`

const visibilities = { '+': 'public', '-': 'private', '#': 'protected' }
const row = (mark, name, type, more) => ({ name, ...(type && { type }), visibility: visibilities[mark], ...more })
const part = (id, subtitle, fields, methods) => ({
  id,
  label: id,
  shape: 'square',
  group: null,
  kind: 'service',
  subtitle,
  rows: [],
  outside: false,
  inside: null,
  status: false,
  owners: [],
  details: [],
  sections: [...(fields ? [{ kind: 'fields', rows: fields }] : []), { kind: 'methods', rows: methods }],
})
const link = (from, to, label, style, end, endWords, relation = true) => ({
  id: from + '>' + to,
  from,
  to,
  label,
  ends: { from: 'none', to: end },
  ...(endWords && { endWords: { from: endWords[0], to: endWords[1] } }),
  ...(relation && { relation }),
  style,
  weight: 'normal',
  heavy: false,
})

/** What the source means, before anything is placed. */
export const view = {
  type: 'class',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'TB',
  nodes: [
    part('OrderLine', '',
      [row('-', 'quantity', 'int'), row('-', 'price', 'Money')],
      [row('+', 'total()', 'Money')]),
    part('Order', '',
      [row('-', 'number', 'String'), row('-', 'status', 'Status')],
      [row('+', 'add(line)'), row('+', 'pay(method)', 'Receipt'), row('+', 'nextNumber()', 'String', { static: true })]),
    part('PaymentMethod', 'interface', null, [
      row('+', 'pay(amount)', 'Receipt', { abstract: true }),
      row('+', 'refund(amount)', 'Receipt', { abstract: true }),
    ]),
    part('Card', '',
      [row('-', 'lastFour', 'String'), row('-', 'expires', 'Date')],
      [row('+', 'pay(amount)', 'Receipt'), row('+', 'refund(amount)', 'Receipt')]),
    part('Customer', '',
      [row('+', 'name', 'String'), row('#', 'email', 'String')],
      [row('+', 'placeOrder()', 'Order')]),
    part('BusinessCustomer', '',
      [row('-', 'taxNumber', 'String'), row('-', 'creditLimit', 'Money')],
      [row('+', 'placeOrder()', 'Order')]),
  ],
  edges: [
    link('OrderLine', 'Order', 'is part of', 'solid', 'diamond', ['at least one', 'one']),
    link('Order', 'PaymentMethod', 'uses', 'dotted', 'open'),
    link('Card', 'PaymentMethod', 'acts as', 'dotted', 'triangle'),
    link('Customer', 'Order', 'places', 'solid', 'open', ['one', 'any number'], false),
    link('Card', 'Customer', 'belongs to', 'solid', 'hollow-diamond', ['any number', 'one']),
    link('BusinessCustomer', 'Customer', 'is a kind of', 'solid', 'triangle'),
  ],
  groups: [],
  story: null,
}

/** The name is on the baseline 27 and the first row 26 under it, or 44 with a subtitle. Rows are 22 apart. */
const box = (id, x, y, h, plate, ...baselines) => {
  const { label, subtitle, sections } = view.nodes.find((node) => node.id === id)
  const placed = ({ name, type }, at) => ({ y: at, lines: [name], ...(type && { type: [type] }) })
  return {
    id, x, y, w: 230, h, titleY: 27, lines: [label], subtitle: subtitle ? [subtitle] : [], detailY: h, details: [],
    rows: [],
    sections: sections.map(({ kind, rows }, i) => ({
      ...(kind === 'methods' && { plate: { y: plate[0], h: plate[1] } }),
      rows: rows.map((written, j) => placed(written, baselines[i][j])),
    })),
  }
}
const boxes = (places) => [
  box('OrderLine', ...places[0], 124, [87, 31], [53, 75], [107]),
  box('Order', ...places[1], 168, [87, 75], [53, 75], [107, 129, 151]),
  box('PaymentMethod', ...places[2], 114, [55, 53], [75, 97]),
  box('Card', ...places[3], 146, [87, 53], [53, 75], [107, 129]),
  box('Customer', ...places[4], 124, [87, 31], [53, 75], [107]),
  box('BusinessCustomer', ...places[5], 124, [87, 31], [53, 75], [107]),
]

/** Distances are along the line, from its start. Words at an end start at their point, or end there. */
const route = (key, corners, distances, label, from, to) => {
  const { endWords } = view.edges.find(({ id }) => id === key)
  const words = ([x, y, anchor = 'start'], text) => ({ x, y, lines: [text], anchor })
  return {
    key,
    points: corners.map(([x, y]) => ({ x, y })),
    label: { x: label[0], y: label[1] },
    distances,
    ...(endWords && { ends: { from: words(from, endWords.from), to: words(to, endWords.to) } }),
  }
}

export const wide = {
  width: 1088,
  height: 434,
  solves: 0,
  boxes: boxes([[844, 14], [429, 14], [14, 14], [14, 274], [429, 274], [844, 274]]),
  groups: [],
  routes: [
    route('OrderLine>Order', [[844, 74], [659, 74]], [0, 185], [752, 78], [838, 62, 'end'], [665, 62]),
    route('Order>PaymentMethod', [[429, 74], [244, 74]], [0, 185], [336, 78]),
    route('Card>PaymentMethod', [[129, 274], [129, 128]], [0, 146], [129, 205]),
    route('Customer>Order', [[544, 274], [544, 182]], [0, 92], [544, 232], [558, 266], [558, 199]),
    route('Card>Customer', [[244, 340], [429, 340]], [0, 185], [336, 344], [250, 328], [423, 328, 'end']),
    route('BusinessCustomer>Customer', [[844, 340], [659, 340]], [0, 185], [752, 344]),
  ],
}

export const phone = {
  width: 328,
  height: 1208,
  solves: 0,
  boxes: boxes([[4, 4], [4, 208], [4, 456], [4, 650], [4, 876], [4, 1080]]),
  groups: [],
  routes: [
    route('OrderLine>Order', [[90, 128], [90, 208]], [0, 80], [90, 172], [104, 145], [104, 200]),
    route('Order>PaymentMethod', [[90, 376], [90, 456]], [0, 80], [90, 420]),
    route('Card>PaymentMethod', [[90, 650], [90, 570]], [0, 80], [90, 614]),
    route('Customer>Order', [[234, 916], [294, 916], [294, 334], [234, 334]], [0, 60, 642, 702],
      [294, 625], [240, 937], [240, 322]),
    route('Card>Customer', [[90, 796], [90, 876]], [0, 80], [90, 840], [104, 813], [104, 868]),
    route('BusinessCustomer>Customer', [[90, 1080], [90, 1000]], [0, 80], [90, 1044]),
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
