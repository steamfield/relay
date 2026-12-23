/** Two branches of different lengths that run at once. */
import { light } from '../../../dist/render/ink.js'
import { board, controls, figure } from './page.mjs'
import { drawing } from './sequence.mjs'

const people = [
  { id: 'shop', label: 'Shop', short: ['Shop'], w: 150, h: 48 },
  { id: 'email', label: 'Email', short: ['Email'], w: 150, h: 48 },
  { id: 'warehouse', label: 'Warehouse', short: ['Warehouse'], w: 150, h: 48 },
  { id: 'courier', label: 'Courier', short: ['Courier'], kind: 'external', w: 150, h: 48 },
]
const rows = (round) => {
  const at = (n) => (n < round ? {} : n === round ? { when: 'now', at: 0.6 } : { when: 'next' })
  return [
    {
      block: 'par',
      branches: [
        { text: 'email the receipt', rows: [{ from: 'shop', to: 'email', text: 'Send receipt', ...at(1) }] },
        {
          text: 'get the order moving',
          rows: [
            { from: 'shop', to: 'warehouse', text: 'Pack order 1042', ...at(1) },
            { from: 'warehouse', to: 'courier', text: 'Book a pickup', ...at(2) },
            { from: 'courier', to: 'warehouse', text: 'Tomorrow, 9 am', reply: true, ...at(3) },
          ],
        },
      ],
    },
  ]
}
const story = (time, messages, progress) => ({
  position: 'Playing · Step 2 of 2', time, caption: 'The receipt goes out while the order is packed', messages,
  steps: [{ name: 'Pay', progress: 1 }, { name: 'Send', progress, current: true }],
})
const first = story('4.10 / 9.60 s', [['Shop → Email · Send receipt', 'In transit'], ['Shop → Warehouse · Pack order 1042', 'In transit']], 0.2)
const second = story('5.90 / 9.60 s', [['Shop → Email · Send receipt', 'Arrived'], ['Shop → Warehouse · Pack order 1042', 'Arrived'], ['Warehouse → Courier · Book a pickup', 'In transit']], 0.5)
const wide = (round) => drawing({ people, rows: rows(round), size: 720, x: { shop: 96, email: 272, warehouse: 448, courier: 624 }, legend: ['message', 'reply', 'external'], ink: light, label: 'At the same time' })
const phone = drawing({ people, rows: rows(1), size: 328, heads: 'names', nameWidth: 112, stagger: true, inset: 1, pitch: 46, x: { shop: 40, email: 121, warehouse: 202, courier: 283 }, legend: ['message', 'reply', 'external'], ink: light, label: 'At the same time, phone' })

export default board('Two branches at the same time', [
  { size: 'middle', note: 'Both branches start, 720 px column', html: figure({ map: wide(1), controls: controls(first) }) },
  { size: 'middle', note: 'The short one is finished, the long one carries on', html: figure({ map: wide(2), controls: controls(second) }) },
  { size: 'phone', note: 'Phone, four names in two rows', html: figure({ map: phone, controls: controls(first) }) },
])
