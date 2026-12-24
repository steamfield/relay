/**
 * research-archive:mocks/032/sequence-still.html: the bank approves the charge or declines it. A view with both of its layouts,
 * every number written by hand from the mock.
 */
import { phone as plainPhone, scene as plain, view as plainView, wide as plainWide } from './sequence-fixtures.mjs'

/** The same diagram in Mermaid. */
export const source = `sequenceDiagram
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
  else Declined
    bank-->>payments: Declined
  end
`

const [pay, charge, approved, paid, declined] = plainView.sequence.items

/** What the source means, before anything is placed. */
export const view = {
  ...plainView,
  sequence: {
    items: [
      pay,
      charge,
      {
        type: 'block',
        key: 'item-1',
        kind: 'alt',
        branches: [
          { key: 'item-2', text: 'Approved', items: [approved, paid] },
          { key: 'item-3', text: 'Declined', items: [declined] },
        ],
      },
    ],
  },
}

/** The same drawing with its messages at other heights, and a frame around each branch. */
function placed(layout, ys, height, frames) {
  return {
    ...layout,
    height,
    routes: layout.routes.map((route, i) => ({
      ...route,
      points: route.points.map(({ x }) => ({ x, y: ys[i] })),
      label: { ...route.label, y: ys[i] - 10 },
    })),
    sequence: {
      ...layout.sequence,
      lines: layout.sequence.lines.map((line) => ({ ...line, bottom: height })),
      frames,
    },
  }
}
const frame = (id, x, y, w, h, text) => ({
  id, x, y, w, h, level: 0, heading: { x: x + 14, y: y + 21, lines: [text] },
})

/** Each frame reaches 74 px past the outer lines, and 26 px follow the last one's gap of 6. */
export const wide = placed(plainWide, [120, 170, 264, 314, 426], 478, [
  frame('item-2', 38, 192, 644, 142, 'Approved'),
  frame('item-3', 38, 354, 644, 92, 'Declined'),
])

/** A frame fills the phone and leaves 7 px on the right for the color that slips out from under it. */
export const phone = placed(plainPhone, [106, 152, 242, 288, 396], 448, [
  frame('item-2', 1, 174, 320, 134, 'Approved'),
  frame('item-3', 1, 328, 320, 88, 'Declined'),
])

/** The prepared diagram, as a published page carries it. */
export const scene = { ...plain, ...view, layouts: { wide, compact: phone } }
