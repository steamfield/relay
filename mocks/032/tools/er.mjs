/** Tables: what the shop's order store keeps. Disposable. */
import { dark, light } from '../../../dist/render/ink.js'
import { board, figure } from './page.mjs'
import { svg } from './sequence.mjs'
import { inPlace, key, keyMark, line, relation, stack, table } from './rows.mjs'

const tables = [
  { id: 'customer', name: 'Customer', fields: [[['PK'], 'id', 'int'], [[], 'name', 'string'], [['UK'], 'email', 'string'], [[], 'joined_on', 'date']] },
  { id: 'address', name: 'Address', fields: [[['PK'], 'id', 'int'], [['FK'], 'customer_id', 'int'], [[], 'street', 'string'], [[], 'city', 'string'], [[], 'postcode', 'string']] },
  { id: 'order', name: 'Order', fields: [[['PK'], 'id', 'int'], [['FK'], 'customer_id', 'int'], [['FK'], 'address_id', 'int'], [[], 'placed_at', 'datetime'], [[], 'status', 'string']] },
  { id: 'item', name: 'Order line', fields: [[['PK', 'FK'], 'order_id', 'int'], [['PK', 'FK'], 'product_id', 'int'], [[], 'quantity', 'int'], [[], 'price', 'decimal']] },
  { id: 'product', name: 'Product', fields: [[['PK'], 'id', 'int'], [[], 'name', 'string'], [[], 'price', 'decimal'], [[], 'in_stock', 'int']] },
  { id: 'payment', name: 'Payment', fields: [[['PK'], 'id', 'int'], [['FK', 'UK'], 'order_id', 'int'], [[], 'amount', 'decimal'], [[], 'paid_at', 'datetime']] },
]
/** An arrow beside the words appears only when they don't read down or to the right. */
const end = (word, below) => ({ mark: word, word, below })
const legend = (p) => [
  [keyMark('PK', 0, 3, p), 'tells them apart', 14],
  [keyMark('FK', 0, 3, p), 'points to another table', 14],
  [keyMark('UK', 0, 3, p), 'no two the same', 14],
  [line(p), 'one can’t exist without the other'],
  [line(p, true), 'each can exist alone'],
]
function drawing(size, at, links, p, label) {
  const parts = Object.values(at)
  const below = key(legend(p), Math.max(...parts.map((n) => n.y + n.h)) + 36, size, p, size < 480 ? 4 : 14)
  return svg(links.map((l) => relation(l, p)).join('') + parts.map((n) => table(n, p)).join('') + below.markup, size, below.height, p, label)
}

function wide(p) {
  const at = inPlace(tables, { customer: [14, 14], order: [429, 14], payment: [844, 14], address: [14, 274], item: [429, 274], product: [844, 274] }, 230)
  const { customer, address, order, item } = at
  return drawing(1088, at, [
    { points: [[244, 64], [429, 64]], dashed: true, label: 'places', from: end('one'), to: end('any number') },
    { points: [[129, customer.y + customer.h], [129, address.y]], dashed: true, label: 'has', from: end('one'), to: end('any number') },
    { points: [[429, 136], [336, 136], [336, 350], [244, 350]], dashed: true, label: 'goes to ↓', at: [336, 248], from: end('any number'), to: end('one', true) },
    { points: [[659, 64], [844, 64]], dashed: true, label: 'is paid by', from: end('one'), to: end('one or none') },
    { points: [[544, order.y + order.h], [544, item.y]], label: 'contains', from: end('one'), to: end('at least one') },
    { points: [[659, 330], [844, 330]], label: 'is for', from: end('any number'), to: end('one') },
  ], p, 'What the order store keeps, wide')
}
function phone(p) {
  const at = stack(tables, 4, 230, 4, (n) => (n.id === 'product' ? 40 : 88)), { customer, address, order, item, product, payment } = at
  const down = (a, b, rest) => ({ points: [[90, a.y + a.h], [90, b.y]], ...rest })
  const lane = 294, one = customer.y + 92, two = order.y + 46, three = order.y + 112, four = payment.y + 44
  return drawing(328, at, [
    down(customer, address, { dashed: true, label: 'has', from: end('one'), to: end('any number') }),
    down(address, order, { dashed: true, label: 'goes to ↑', from: end('one'), to: end('any number') }),
    down(order, item, { label: 'contains', from: end('one'), to: end('at least one') }),
    down(item, product, { label: 'is for', from: end('any number'), to: end('one') }),
    { points: [[234, one], [lane, one], [lane, two], [234, two]], dashed: true, label: 'places', at: [lane, (one + two) / 2], from: end('one'), to: end('any number', true) },
    { points: [[234, three], [lane, three], [lane, four], [234, four]], dashed: true, label: 'is paid by', at: [lane, (three + four) / 2], from: end('one'), to: end('one or none', true) },
  ], p, 'What the order store keeps, phone')
}
const path = ['Shop', 'Order store']
const page = (theme, p) => board('What the order store keeps', [
  { size: 'colors', note: 'Desktop, 1088 px column', html: figure({ theme, path, map: wide(p) }) },
  { size: 'phone', note: 'Phone, 328 px column', html: figure({ theme, path, map: phone(p) }) },
], theme)
export const sample = page('light', light)
export const inDark = page('dark', dark)
