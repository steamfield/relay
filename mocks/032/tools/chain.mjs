/** One type inside another: a flowchart, the sequence inside one of its parts, and the states inside a participant. Disposable. */
import { dark, light, text } from '../../../dist/render/ink.js'
import { glyphs } from '../../../dist/render/glyphs.js'
import { board, figure } from './page.mjs'
import { chart, link, part } from './flowchart.mjs'
import { choice, finish, start, state } from './states.mjs'
import { key as messageKey, sequence, svg } from './sequence.mjs'
import { key } from './rows.mjs'

const shopKeys = ['service', 'store', 'later', 'deferred']
const shop = (p) => chart({
  size: 1088, bottom: 254, keys: shopKeys, label: 'Shop, wide',
  parts: [
    { shape: 'pill', x: 90, y: 88, w: 150, h: 48, lines: ['Storefront'] }, { x: 400, y: 70, w: 210, h: 84, lines: ['Payments'], inside: '6 messages' },
    { shape: 'cylinder', x: 800, y: 24, w: 160, h: 64, lines: ['Order store'], color: 'store' }, { shape: 'pipe', x: 800, y: 142, w: 160, h: 56, lines: ['To pack'], color: 'later' },
  ],
  links: [
    { points: [[240, 112], [400, 112]], label: 'pays', at: [316, 102] },
    { points: [[610, 92], [706, 92], [706, 56], [800, 56]], label: 'saves', at: [750, 46] },
    { points: [[610, 132], [706, 132], [706, 170], [800, 170]], dotted: true, later: true, label: 'once paid', at: [750, 160] },
  ],
}, p)
const shopPhone = (p) => chart({
  size: 328, bottom: 322, keys: shopKeys, label: 'Shop, phone',
  parts: [
    { shape: 'pill', x: 89, y: 6, w: 150, h: 46, lines: ['Storefront'] }, { x: 64, y: 98, w: 200, h: 80, lines: ['Payments'], inside: '6 messages' },
    { shape: 'cylinder', x: 6, y: 232, w: 140, h: 62, lines: ['Order store'], color: 'store' }, { shape: 'pipe', x: 176, y: 236, w: 140, h: 54, lines: ['To pack'], color: 'later' },
  ],
  links: [
    { points: [[164, 52], [164, 98]], label: 'pays', at: [164, 76] },
    { points: [[100, 178], [100, 232]], label: 'saves', at: [100, 206] },
    { points: [[230, 178], [230, 236]], dotted: true, later: true, label: 'once paid', at: [230, 208] },
  ],
}, p)

const rows = [
  { from: 'store', to: 'charge', text: 'Pay for order' }, { from: 'charge', to: 'bank', text: 'Take $42' },
  { block: 'alt', branches: [
    { text: 'Approved', rows: [{ from: 'bank', to: 'charge', text: 'Approved', reply: true }, { from: 'charge', to: 'store', text: 'Paid', reply: true }] },
    { text: 'Declined', rows: [{ from: 'bank', to: 'charge', text: 'Declined', reply: true }, { from: 'charge', to: 'store', text: 'Try again', reply: true }] },
  ] },
]
const people = [{ id: 'store', label: 'Storefront' }, { id: 'charge', label: 'Charge' }, { id: 'bank', label: 'Card provider' }]
/** The part Back returns to keeps the keyboard's place. */
const ring = (x, y, w, h, p) => `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="7" fill="none" stroke="${p.action}" stroke-width="2"/>`
const outside = (x, y, w, h, name, p) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${p.outside}" stroke="${p.muted}" stroke-width="1.25" stroke-dasharray="5 4"/>` + name.map((l, i) => text(l, x + (w < 120 ? 9 : 14), y + (h < 70 ? 24 : 34) + i * 18, p.muted, 650, w < 120 ? 13 : 15)).join('')

function payments(p, focus) {
  const size = 760, x = { store: 112, charge: 380, bank: 648 }, top = 86
  const made = sequence({ people, rows, size, x, heads: 'none', inset: 14, ink: p, still: true })
  const keyed = messageKey(['message', 'reply'], top + made.height + 14, p, size)
  return svg(
    `<g transform="translate(0 ${top})">${made.markup}</g>` + outside(27, 6, 170, 80, ['Storefront'], p) + part({ x: 290, y: 6, w: 180, h: 80, lines: ['Charge'], inside: '5 states' }, p) + outside(563, 6, 170, 80, ['Card provider'], p) + (focus ? ring(290, 6, 180, 80, p) : '') + keyed.markup,
    size, top + made.height + 14 + keyed.height, p, 'Payments',
  )
}
function paymentsPhone(p) {
  const size = 328, w = 104, x = { store: 54, charge: 164, bank: 274 }, h = 62
  const made = sequence({ people, rows, size, x, heads: 'none', nameWidth: w, pitch: 46, inset: 1, ink: p, still: true })
  const keyed = messageKey(['message', 'reply'], h + 2 + made.height + 14, p, size, 2)
  const charge =
    `<rect x="112" y="2" width="${w}" height="${h}" rx="4" fill="${p.face}" stroke="${p.stroke}" stroke-width="2"/>` + text('Charge', 121, 26, p.ink, 650) + text('5 states', 121, 50, p.action, 650) +
    `<path transform="translate(194 38) scale(.875)" d="${glyphs.inside}" fill="none" stroke="${p.action}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`
  return svg(`<g transform="translate(0 ${h + 2})">${made.markup}</g>` + outside(2, 2, w, h, ['Storefront'], p) + charge + outside(222, 2, w, h, ['Card', 'provider'], p) + keyed.markup, size, h + 16 + made.height + keyed.height, p, 'Payments, phone')
}

const stateKey = (p) => [[start(10, 10, p), 'starts here', 20], [finish(10, 10, p), 'ends here', 20], [`<g transform="translate(10 10) scale(.7)">${choice(0, 0, p)}</g>`, 'one or the other', 20]]
function states(size, bottom, boxes, links, dots, p) {
  const below = key(stateKey(p), bottom, size, p)
  return svg(links.map((l) => link(l, p)).join('') + boxes.map((s) => state(s, p)).join('') + dots + below.markup, size, below.height, p, 'Charge')
}
const charge = (p) => states(1088, 282, [
  { x: 60, y: 46, w: 110, name: 'New' }, { x: 290, y: 46, w: 124, name: 'Asked' }, { x: 610, y: 46, w: 120, name: 'Paid' }, { x: 860, y: 46, w: 126, name: 'Refunded' }, { x: 422, y: 186, w: 124, name: 'Declined' },
], [
  { points: [[35, 72], [60, 72]] }, { points: [[170, 72], [290, 72]], label: 'ask the bank', at: [226, 62] }, { points: [[414, 72], [469, 72]] },
  { points: [[499, 72], [610, 72]], label: 'approved', at: [550, 62] }, { points: [[484, 87], [484, 186]], label: 'declined', at: [484, 138] },
  { points: [[422, 212], [352, 212], [352, 98]], label: 'another card', at: [352, 158] }, { points: [[730, 72], [860, 72]], label: 'money back', at: [790, 62] },
  { points: [[986, 72], [1031, 72]] }, { points: [[670, 98], [670, 212], [1040, 212], [1040, 81]], label: 'kept', at: [850, 216] },
], start(28, 72, p) + choice(484, 72, p) + finish(1040, 72, p), p)
const chargePhone = (p) => states(328, 562, [
  { x: 30, y: 44, w: 120, name: 'New' }, { x: 30, y: 144, w: 120, name: 'Asked' }, { x: 30, y: 316, w: 120, name: 'Paid' }, { x: 30, y: 420, w: 120, name: 'Refunded' }, { x: 202, y: 214, w: 120, name: 'Declined' },
], [
  { points: [[90, 19], [90, 44]] }, { points: [[90, 96], [90, 144]], label: 'ask the bank', at: [90, 122] }, { points: [[90, 196], [90, 225]] },
  { points: [[105, 240], [202, 240]], label: 'declined', at: [150, 230] }, { points: [[262, 214], [262, 170], [150, 170]], label: 'another card', at: [236, 174] },
  { points: [[90, 255], [90, 316]], label: 'approved', at: [90, 287] }, { points: [[90, 368], [90, 420]], label: 'money back', at: [90, 396] },
  { points: [[90, 472], [90, 517]] }, { points: [[150, 342], [262, 342], [262, 526], [99, 526]], label: 'kept', at: [262, 436] },
], start(90, 12, p) + choice(90, 240, p) + finish(90, 526, p), p)

const views = `<div class="relay-outline"><ul><li><button aria-expanded="true">−</button><button>Shop</button><ul><li><button aria-expanded="true">−</button><button>Payments</button><ul><li><button aria-current="location">Charge</button></li></ul></li></ul></li></ul></div></nav>`
const opened = (html) => html.replace('class="relay-views"', 'class="relay-views" aria-expanded="true"').replace('</nav>', views)
const two = ['Shop', 'Payments'], three = [...two, 'Charge']
const page = (theme, p) => {
  const drawn = (rest) => figure({ theme, ...rest })
  return board('A flowchart, a sequence and a state diagram, one inside the other', [
    { size: 'level', note: '1. The shop, a flowchart. Payments opens', html: drawn({ title: 'Shop', map: shop(p) }) },
    { size: 'phone', note: 'The same on a phone, 328 px', html: drawn({ title: 'Shop', map: shopPhone(p) }) },
    { size: 'level', note: '2. Inside Payments, a sequence. Charge opens', html: drawn({ path: two, map: payments(p) }) },
    { size: 'phone', note: 'Back goes to Shop', html: drawn({ path: two, map: paymentsPhone(p) }) },
    { size: 'level', note: '3. Inside Charge, its states', html: drawn({ path: three, map: charge(p) }) },
    { size: 'phone', note: 'Back goes to Payments', html: drawn({ path: three, map: chargePhone(p) }) },
    { size: 'level', note: 'After Back from Charge: Payments again, with Charge still marked', html: drawn({ path: two, map: payments(p, true) }) },
    { size: 'phone', note: 'Views shows the whole path on a phone', html: opened(drawn({ path: three, map: chargePhone(p) })) },
  ], theme)
}
export const sample = page('light', light)
export const inDark = page('dark', dark)
