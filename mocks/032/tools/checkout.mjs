/** The checkout sequence from Plans/sequence.md: mid-play in light and dark, as a still, and after it has played. */
import { dark, light } from '../../../dist/render/ink.js'
import { board, controls, figure, names } from './page.mjs'
import { drawing } from './sequence.mjs'

const why = 'For the bank’s answer'
const people = (state) => [
  { id: 'checkout', label: 'Checkout', short: ['Checkout'], outside: true, w: 160, h: 48 },
  { id: 'payments', label: 'Payments', short: ['Payments'], state, w: 160, h: state ? 72 : 48 },
  { id: 'bank', label: 'Card provider', short: ['Card', 'provider'], outside: true, w: 160, h: 48 },
]
const charge = (wait) => [
  { from: 'checkout', to: 'payments', text: 'Pay for order' },
  { from: 'payments', to: 'bank', text: 'Charge $42' },
  { id: 'payments', state: 'waiting', why, when: wait },
]
const answer = (moment) => {
  const [first, then, skipped] = { playing: [{ when: 'now', at: 0.55 }, 'next', true], still: [{}, 'past'], played: [{}, 'past', true] }[moment]
  return [
    {
      block: 'alt',
      branches: [
        {
          text: 'Approved',
          rows: [
            { from: 'bank', to: 'payments', text: 'Approved', reply: true, ...first },
            { from: 'payments', to: 'checkout', text: 'Paid', reply: true, when: then },
            { id: 'payments', state: 'done', when: then },
          ],
        },
        { text: 'Declined', skipped, rows: [{ from: 'bank', to: 'payments', text: 'Declined', reply: true, when: skipped ? 'skipped' : 'past' }] },
      ],
    },
  ]
}
const story = {
  position: 'Playing · Step 2 of 2',
  time: '5.05 / 8.20 s',
  caption: 'The bank approves, and checkout can finish',
  messages: [['Card provider → Payments · Approved', 'In transit · Payments waiting']],
  steps: [{ name: 'Charge', progress: 1 }, { name: 'Answer', progress: 0.36, current: true }],
}
const path = ['Shop', 'Payments']
const column = 320 / 3
const wide = { size: 720, x: { checkout: 112, payments: 360, bank: 608 } }
const narrow = { size: 328, inset: 1, pitch: 46, x: { checkout: column / 2, payments: 164, bank: 328 - column / 2 } }

function playing(title, ink, theme) {
  const big = drawing({ people: people('waiting'), rows: [...charge(), ...answer('playing')], ink, label: 'Checkout, wide', ...wide })
  const phone = drawing({ people: people('waiting'), rows: answer('playing'), heads: 'none', ink, label: 'Checkout, phone', ...narrow })
  const pinned = names(people('waiting').map((n) => (n.state ? { ...n, detail: why } : n)))
  return board(title, [
    { size: 'wide', note: 'Desktop, 1120 px column', html: figure({ theme, path, map: big, controls: controls(story), beside: 720 }) },
    { size: 'phone', note: 'Phone, 328 px column', html: figure({ theme, path, map: pinned + phone, controls: controls(story), scope: 'Show all 5 messages' }) },
  ], theme)
}
export const sample = playing('Checkout sequence, mid-play', light, 'light')
export const inDark = playing('Checkout sequence, mid-play, dark', dark, 'dark')

const all = (moment, wait) => [...charge(wait), ...answer(moment)]
export const still = board('Checkout sequence, still and played', [
  { size: 'middle', note: 'The still, 720 px column', html: figure({ title: 'Payments', map: drawing({ people: people(), rows: all('still'), still: true, ink: light, label: 'Still', ...wide }) }) },
  { size: 'phone', note: 'The still, 328 px column', html: figure({ title: 'Payments', map: drawing({ people: people(), rows: all('still'), still: true, heads: 'names', nameWidth: 100, ink: light, label: 'Still, phone', ...narrow }) }) },
  { size: 'middle', note: 'After the story has played', html: figure({ map: drawing({ people: people('done'), rows: all('played', 'ended'), ink: light, label: 'Played', ...wide }) }) },
])
