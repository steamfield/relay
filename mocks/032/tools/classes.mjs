/** Classes: how the code behind an order fits together. Disposable. */
import { dark, light, text } from '../../../dist/render/ink.js'
import { board, figure } from './page.mjs'
import { svg } from './sequence.mjs'
import { inPlace, key, line, relation, stack, table } from './rows.mjs'

const classes = [
  { id: 'item', name: 'OrderLine', fields: [['−', 'quantity', 'int'], ['−', 'price', 'Money']], methods: [['+', 'total()', 'Money']] },
  { id: 'order', name: 'Order', fields: [['−', 'number', 'String'], ['−', 'status', 'Status']], methods: [['+', 'add(line)'], ['+', 'pay(method)', 'Receipt'], ['+', 'nextNumber()', 'String', 'static']] },
  { id: 'method', name: 'PaymentMethod', subtitle: 'interface', methods: [['+', 'pay(amount)', 'Receipt', 'abstract'], ['+', 'refund(amount)', 'Receipt', 'abstract']] },
  { id: 'card', name: 'Card', fields: [['−', 'lastFour', 'String'], ['−', 'expires', 'Date']], methods: [['+', 'pay(amount)', 'Receipt'], ['+', 'refund(amount)', 'Receipt']] },
  { id: 'customer', name: 'Customer', fields: [['+', 'name', 'String'], ['#', 'email', 'String']], methods: [['+', 'placeOrder()', 'Order']] },
  { id: 'business', name: 'BusinessCustomer', fields: [['−', 'taxNumber', 'String'], ['−', 'creditLimit', 'Money']], methods: [['+', 'placeOrder()', 'Order']] },
]
const sign = (value, p) => text(value, 2, 15, p.muted, 600)
const legend = (p) => [
  [`<rect width="30" height="20" rx="3" fill="${p.face}" stroke="${p.stroke}" stroke-width="1.25"/><rect x="3" y="8" width="24" height="9" rx="1" fill="${p.tint}"/>`, 'what it can do'],
  [sign('+', p), 'anyone can use it', 12],
  [sign('−', p), 'only for itself', 12],
  [sign('#', p), 'for itself and its kinds', 12],
  [text('abc', 0, 15, p.ink, 400, 13, 'font-style="italic"'), 'each kind does it its own way', 24],
  [text('abc', 0, 15, p.ink, 400, 13, 'text-decoration="underline"'), 'one shared by all', 24],
  [line(p, false, 'open'), 'knows about'],
]
function drawing(size, at, links, p, label) {
  const parts = Object.values(at)
  const below = key(legend(p), Math.max(...parts.map((n) => n.y + n.h)) + 36, size, p, size < 480 ? 4 : 14)
  return svg(links.map((l) => relation(l, p)).join('') + parts.map((n) => table(n, p)).join('') + below.markup, size, below.height, p, label)
}
/** Every phrase reads towards the mark: "Card acts as PaymentMethod". */
const uses = { dashed: true, label: 'uses', to: { mark: 'open' } }
const part = { label: 'is part of', from: { word: 'at least one' }, to: { mark: 'whole', word: 'one' } }
const acts = { dashed: true, label: 'acts as', to: { mark: 'kind' } }
const places = { label: 'places', from: { word: 'one' }, to: { mark: 'open', word: 'any number' } }
const belongs = { label: 'belongs to', from: { word: 'any number' }, to: { mark: 'holds', word: 'one' } }
const kind = { label: 'is a kind of', to: { mark: 'kind' } }

function wide(p) {
  const at = inPlace(classes, { method: [14, 14], order: [429, 14], item: [844, 14], card: [14, 274], customer: [429, 274], business: [844, 274] }, 230)
  const { method, order, card, customer } = at
  return drawing(1088, at, [
    { points: [[429, 74], [244, 74]], ...uses },
    { points: [[844, 74], [659, 74]], ...part },
    { points: [[129, card.y], [129, method.y + method.h]], ...acts },
    { points: [[544, customer.y], [544, order.y + order.h]], ...places },
    { points: [[244, 340], [429, 340]], ...belongs },
    { points: [[844, 340], [659, 340]], ...kind },
  ], p, 'How the order code fits together, wide')
}
function phone(p) {
  const at = stack(classes, 4, 230, 4, 80), { item, order, method, card, customer, business } = at
  const down = (a, b, rest) => ({ points: [[90, a.y + a.h], [90, b.y]], ...rest })
  const up = (a, b, rest) => ({ points: [[90, a.y], [90, b.y + b.h]], ...rest })
  const lane = 294, from = customer.y + 40, to = order.y + 126
  return drawing(328, at, [
    down(item, order, part), down(order, method, uses), up(card, method, acts), down(card, customer, belongs), up(business, customer, kind),
    { points: [[234, from], [lane, from], [lane, to], [234, to]], ...places, from: { word: 'one', below: true }, at: [lane, (from + to) / 2] },
  ], p, 'How the order code fits together, phone')
}
const path = ['Shop', 'Order code']
const page = (theme, p) => board('How the order code fits together', [
  { size: 'colors', note: 'Desktop, 1088 px column', html: figure({ theme, path, map: wide(p) }) },
  { size: 'phone', note: 'Phone, 328 px column', html: figure({ theme, path, map: phone(p) }) },
], theme)
export const sample = page('light', light)
export const inDark = page('dark', dark)
