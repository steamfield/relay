/** A long still with every block type, every kind of participant, notes, activation, create and destroy. */
import { light } from '../../../dist/render/ink.js'
import { board, figure } from './page.mjs'
import { drawing, key, sequence, svg } from './sequence.mjs'

const w = 156, h = 48
const people = [
  { id: 'customer', label: 'Customer', short: ['Customer'], kind: 'person', w, h },
  { id: 'shop', label: 'Shop', short: ['Shop'], w, h },
  { id: 'orders', label: 'Orders', short: ['Orders'], shape: 'cylinder', w, h },
  { id: 'queue', label: 'Receipts', short: ['Receipts'], kind: 'queue', w, h },
  { id: 'worker', label: 'Printer', short: ['Printer'], kind: 'worker', created: true, w, h },
  { id: 'bank', label: 'Card provider', short: ['Card', 'provider'], kind: 'external', w, h },
]
let n = 0
const send = (from, to, text, more = {}) => ({ from, to, text, n: ++n, ...more })
const reply = { reply: true }
const rows = [
  { note: 'Prices are checked again here', short: ['Prices are checked', 'again here'], over: ['customer', 'shop'] },
  send('customer', 'shop', 'Check out', { starts: 'shop' }),
  send('shop', 'shop', 'Total the basket'),
  { block: 'break', branches: [{ text: 'the basket is empty', rows: [send('shop', 'customer', 'Nothing to pay for', reply)] }] },
  {
    block: 'critical',
    branches: [
      { text: 'saving the order', rows: [send('shop', 'orders', 'Save order'), send('orders', 'shop', 'Order 1042', reply)] },
      { text: 'Orders is down', rows: [send('shop', 'customer', 'Try again later', reply)] },
    ],
  },
  {
    block: 'loop',
    branches: [
      {
        text: 'until approved, up to 3 times',
        rows: [
          send('shop', 'bank', 'Charge $42', { far: 'Card provider' }),
          { id: 'customer', state: 'waiting', why: 'For the shop' },
          { id: 'shop', state: 'waiting', why: 'For the bank’s answer' },
          {
            block: 'alt',
            branches: [
              { text: 'approved', rows: [send('bank', 'shop', 'Approved', { ...reply, far: 'Card provider' })] },
              { text: 'declined', rows: [send('bank', 'shop', 'Declined', { ...reply, far: 'Card provider' })] },
            ],
          },
        ],
      },
    ],
  },
  { block: 'break', branches: [{ text: 'declined 3 times', rows: [send('shop', 'customer', 'Card declined', reply)] }] },
  { stop: 'shop' },
  { block: 'opt', branches: [{ text: 'a gift card was used', rows: [send('shop', 'orders', 'Use gift card')] }] },
  {
    block: 'par',
    branches: [
      { text: 'tell the customer', rows: [send('shop', 'customer', 'Paid', reply), { id: 'customer', state: 'done' }] },
      { text: 'print the receipt', rows: [send('shop', 'queue', 'Receipt 1042', { end: 'open', far: 'Receipts' })] },
    ],
  },
  { rect: '#e8f1df', rows: [send('queue', 'worker', 'Start', { creates: 'worker' }), send('worker', 'customer', 'Text a copy', { end: 'cross', far: 'Printer' }), { ends: 'worker', on: '#e8f1df' }] },
]
const legend = ['message', 'reply', 'later', 'busy', 'store', 'work', 'external']
const box = { label: 'Our systems', ids: ['shop', 'orders', 'queue'] }
const place = (from, step) => Object.fromEntries(people.map((p, i) => [p.id, from + step * i]))
const wide = drawing({ people, rows, size: 1040, x: place(88, 172), box, legend, still: true, repeat: true, ink: light, label: 'Order, every block' })
const names = (items) => items.map((item) => ({ ...item, ...(item.id === 'customer' && item.state === 'waiting' && { who: 'Customer' }), ...(item.branches && { branches: item.branches.map((b) => ({ ...b, rows: names(b.rows) })) }) }))
const scrolled = sequence({ people, rows: names(rows), size: 640, x: place(52, 104), heads: 'names', nameWidth: 88, box, inset: 1, pitch: 46, still: true, ink: light })
const legendOnly = key(legend, 4, light, 328, 2)

export default board('A long sequence with every block', [
  { size: 'long', note: 'Desktop, 1040 px column', html: figure({ title: 'An order, start to finish', map: wide }) },
  { size: 'phone', note: 'Phone, six participants scroll sideways', html: figure({ title: 'An order, start to finish', map: `<div class="sideways">${svg(scrolled.markup, 640, scrolled.height, light, 'Order, phone')}</div>${svg(legendOnly.markup, 328, legendOnly.height, light, 'Legend')}` }) },
])
