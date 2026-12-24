/**
 * What the shop's order store keeps, from research-archive:mocks/032/er.html. A view with both of its layouts, with the places
 * taken by hand from the mock. Layout has rules of its own to meet, so the two drawings here are for tests of
 * drawing and of the published format.
 */

/** The same diagram in Mermaid. */
export const source = `erDiagram
  customer["Customer"] {
    int id PK
    string name
    string email UK "Where the receipt goes"
    date joined_on
  }
  address["Address"] {
    int id PK
    int customer_id FK
    string street
    string city
    string postcode
  }
  order["Order"] {
    int id PK
    int customer_id FK
    int address_id FK
    datetime placed_at
    string status
  }
  item["Order line"] {
    int order_id PK, FK
    int product_id PK, FK
    int quantity
    decimal price
  }
  product["Product"] {
    int id PK
    string name
    decimal price
    int in_stock
  }
  payment["Payment"] {
    int id PK
    int order_id FK, UK
    decimal amount
    datetime paid_at
  }
  customer ||..o{ order : places
  customer ||..o{ address : has
  order }o..|| address : "goes to"
  order ||..o| payment : "is paid by"
  order ||--|{ item : contains
  item }o--|| product : "is for"
`

const row = (name, type, ...keys) => ({ name, type, ...(keys.length && { keys }) })
const table = (id, label, ...rows) => ({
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
  sections: [{ kind: 'fields', rows }],
})
const link = (from, to, label, style, ends, endWords) => ({
  id: from + '>' + to,
  from,
  to,
  label,
  ends: { from: ends[0], to: ends[1] },
  endWords: { from: endWords[0], to: endWords[1] },
  style,
  weight: 'normal',
  heavy: false,
})

/** What the source means, before anything is placed. */
export const view = {
  type: 'er',
  path: 'diagram',
  title: '',
  summary: '',
  direction: 'TB',
  nodes: [
    table('customer', 'Customer',
      row('id', 'int', 'primary'),
      row('name', 'string'),
      { ...row('email', 'string', 'unique'), comment: 'Where the receipt goes' },
      row('joined_on', 'date')),
    table('address', 'Address',
      row('id', 'int', 'primary'),
      row('customer_id', 'int', 'foreign'),
      row('street', 'string'),
      row('city', 'string'),
      row('postcode', 'string')),
    table('order', 'Order',
      row('id', 'int', 'primary'),
      row('customer_id', 'int', 'foreign'),
      row('address_id', 'int', 'foreign'),
      row('placed_at', 'datetime'),
      row('status', 'string')),
    table('item', 'Order line',
      row('order_id', 'int', 'primary', 'foreign'),
      row('product_id', 'int', 'primary', 'foreign'),
      row('quantity', 'int'),
      row('price', 'decimal')),
    table('product', 'Product',
      row('id', 'int', 'primary'),
      row('name', 'string'),
      row('price', 'decimal'),
      row('in_stock', 'int')),
    table('payment', 'Payment',
      row('id', 'int', 'primary'),
      row('order_id', 'int', 'foreign', 'unique'),
      row('amount', 'decimal'),
      row('paid_at', 'datetime')),
  ],
  edges: [
    link('customer', 'order', 'places', 'dotted', ['one', 'any'], ['one', 'any number']),
    link('customer', 'address', 'has', 'dotted', ['one', 'any'], ['one', 'any number']),
    link('order', 'address', 'goes to', 'dotted', ['any', 'one'], ['any number', 'one']),
    link('order', 'payment', 'is paid by', 'dotted', ['one', 'maybe'], ['one', 'one or none']),
    link('order', 'item', 'contains', 'solid', ['one', 'some'], ['one', 'at least one']),
    link('item', 'product', 'is for', 'solid', ['any', 'one'], ['any number', 'one']),
  ],
  groups: [],
  story: null,
}

/** The name is on the baseline 27, the first field 26 under it and the others 22 apart. */
const baselines = [53, 75, 97, 119, 141]
const box = (id, x, y, h) => {
  const { label, sections } = view.nodes.find((node) => node.id === id)
  const rows = sections[0].rows.map(({ name, type }, i) => ({ y: baselines[i], lines: [name], type: [type] }))
  return {
    id, x, y, w: 230, h, titleY: 27, lines: [label], subtitle: [], detailY: h, details: [], rows: [],
    sections: [{ rows }],
  }
}

/** Distances are along the line, from its start. Words at an end start at their point, or end there. */
const route = (key, corners, distances, label, from, to, reads) => {
  const { endWords } = view.edges.find(({ id }) => id === key)
  const words = ([x, y, anchor = 'start'], text) => ({ x, y, lines: [text], anchor })
  return {
    key,
    points: corners.map(([x, y]) => ({ x, y })),
    label: { x: label[0], y: label[1] },
    distances,
    ends: { from: words(from, endWords.from), to: words(to, endWords.to) },
    ...(reads && { reads }),
  }
}

export const wide = {
  width: 1088,
  height: 442,
  solves: 0,
  boxes: [
    box('customer', 14, 14, 132),
    box('address', 14, 274, 154),
    box('order', 429, 14, 154),
    box('item', 429, 274, 132),
    box('product', 844, 274, 132),
    box('payment', 844, 14, 132),
  ],
  groups: [],
  routes: [
    route('customer>order', [[244, 64], [429, 64]], [0, 185], [336, 68], [250, 52], [423, 52, 'end']),
    route('customer>address', [[129, 146], [129, 274]], [0, 128], [129, 214], [143, 163], [143, 266]),
    // The order is above the address, so the text needs no arrow, although the mock has one.
    route('order>address', [[429, 136], [336, 136], [336, 350], [244, 350]], [0, 93, 307, 399],
      [336, 248], [423, 124, 'end'], [250, 371]),
    route('order>payment', [[659, 64], [844, 64]], [0, 185], [752, 68], [665, 52], [838, 52, 'end']),
    route('order>item', [[544, 168], [544, 274]], [0, 106], [544, 225], [558, 185], [558, 266]),
    route('item>product', [[659, 330], [844, 330]], [0, 185], [752, 334], [665, 318], [838, 318, 'end']),
  ],
}

export const phone = {
  width: 328,
  height: 1236,
  solves: 0,
  boxes: [
    box('customer', 4, 4, 132),
    box('address', 4, 224, 154),
    box('order', 4, 466, 154),
    box('item', 4, 708, 132),
    box('product', 4, 928, 132),
    box('payment', 4, 1100, 132),
  ],
  groups: [],
  routes: [
    route('customer>order', [[234, 96], [294, 96], [294, 512], [234, 512]], [0, 60, 476, 536],
      [294, 304], [240, 84], [240, 533]),
    route('customer>address', [[90, 136], [90, 224]], [0, 88], [90, 184], [104, 153], [104, 216]),
    route('order>address', [[90, 466], [90, 378]], [0, 88], [90, 426], [104, 458], [104, 395], 'up'),
    route('order>payment', [[234, 578], [294, 578], [294, 1144], [234, 1144]], [0, 60, 626, 686],
      [294, 861], [240, 566], [240, 1165]),
    route('order>item', [[90, 620], [90, 708]], [0, 88], [90, 668], [104, 637], [104, 700]),
    route('item>product', [[90, 840], [90, 928]], [0, 88], [90, 888], [104, 857], [104, 920]),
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
