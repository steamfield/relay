/** The system diagram as a reader finds it after clicking a task in a plan. Disposable. */
import { dark, light, text } from '../../../dist/render/ink.js'
import { renderSvg } from '../../../dist/render/index.js'
import { compile } from '../../../dist/core/index.js'
import { board, controls, figure } from './page.mjs'
import { chart } from './flowchart.mjs'
import { drawing } from './sequence.mjs'
import { sample as order } from './states.mjs'
import { gantt } from './gantt.mjs'
import { plan } from './plan.mjs'

const css = `
.from { display: flex; align-items: center; gap: 12px 24px; justify-content: space-between; margin: 0 0 16px; padding: 10px 10px 10px 16px; border: 1px solid #7b8983; border-radius: 4px; background: #e4ece8; font-size: 15px; line-height: 22px }
.from span { color: #3b4843 }
.from > button { flex: none; min-height: 44px; padding: 0 14px; font: 650 14px/20px system-ui, sans-serif; color: #121816; background: #fff; border: 1.25px solid #36443e; border-radius: 4px }
.dark .from { background: #30433c; border-color: #71857c } .dark .from span { color: #d4e0da }
.dark .from > button { color: #edf3f0; background: #1b2824; border-color: #a9bbb2 }
.from .to { all: unset; color: #2254b5; font-weight: 650; cursor: pointer } .dark .from .to { color: #95baff }
.phone .from { flex-direction: column; align-items: stretch; padding: 12px }
`
const page = (...rest) => board(...rest).replace('</style>', css + '</style>')
/** What the reader came from, and the way back to it. */
const came = (task, dates, names, html, place = '') => `<div class="from"><div><strong>${task}</strong> <span>changes ${names.map((n) => `<button type="button" class="to">${n}</button>`).join(' and ')}${place}, ${dates}</span></div><button type="button">Return to Checkout rebuild</button></div>${html}`

/** The tag hangs over a part's top right corner, clear of a link that arrives in the middle. */
function tag(right, y, p, size = Infinity) {
  const w = 82, x = Math.min(right + 14, size - 2) - w
  return (
    `<g transform="translate(${x} ${y - 13})"><path d="M11 0H${w - 3}q3 0 3 3V19q0 3 -3 3H11L0 11Z" fill="${p.ink}" stroke="${p.paper}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke"/>` +
    `<circle cx="12" cy="11" r="2.5" fill="${p.paper}"/>${text('Changes', 20, 15.5, p.paper, 650)}</g>`
  )
}
const over = (drawn, tags) => drawn.replace(/<\/svg>$/, tags + '</svg>')

const keys = ['service', 'store', 'later', 'external', 'deferred']
const shop = {
  size: 1088, bottom: 312, keys, label: 'Shop, wide',
  parts: [
    { shape: 'pill', x: 24, y: 58, w: 140, h: 48, lines: ['Checkout'] },
    { x: 262, y: 52, w: 176, h: 60, lines: ['Orders'] },
    { x: 540, y: 40, w: 200, h: 84, lines: ['Payments'], inside: '5 messages' },
    { x: 852, y: 52, w: 176, h: 60, lines: ['Card provider'], kind: 'external' },
    { shape: 'cylinder', x: 24, y: 206, w: 140, h: 66, lines: ['Carts'], color: 'store' },
    { shape: 'cylinder', x: 262, y: 206, w: 176, h: 66, lines: ['Order history'], color: 'store' },
    { x: 540, y: 210, w: 150, h: 58, lines: ['Email'], kind: 'worker', color: 'later' },
  ],
  links: [
    { points: [[164, 82], [262, 82]], label: 'order', at: [208, 74] },
    { points: [[438, 82], [540, 82]], label: 'charge', at: [484, 74] },
    { points: [[740, 82], [852, 82]], label: 'asks', at: [790, 74] },
    { points: [[94, 106], [94, 204]], label: 'saves', at: [94, 160] },
    { points: [[310, 112], [310, 204]], label: 'writes', at: [310, 164] },
    { points: [[400, 112], [400, 164], [615, 164], [615, 210]], dotted: true, later: true },
  ],
}
const tall = {
  size: 328, bottom: 524, keys, label: 'Shop, phone',
  parts: [
    { shape: 'pill', x: 10, y: 8, w: 140, h: 44, lines: ['Checkout'] },
    { shape: 'cylinder', x: 200, y: 4, w: 112, h: 56, lines: ['Carts'], color: 'store' },
    { x: 10, y: 104, w: 140, h: 54, lines: ['Orders'] },
    { shape: 'cylinder', x: 180, y: 100, w: 136, h: 62, lines: ['Order history'], color: 'store' },
    { x: 10, y: 316, w: 176, h: 84, lines: ['Payments'], inside: '5 messages' },
    { x: 196, y: 208, w: 122, h: 54, lines: ['Email'], kind: 'worker', color: 'later' },
    { x: 10, y: 446, w: 176, h: 56, lines: ['Card provider'], kind: 'external' },
  ],
  links: [
    { points: [[80, 52], [80, 104]], label: 'order', at: [80, 80] },
    { points: [[150, 30], [200, 30]] },
    { points: [[150, 131], [180, 131]] },
    { points: [[60, 158], [60, 316]], label: 'charge', at: [60, 236] },
    { points: [[116, 158], [116, 235], [196, 235]], dotted: true, later: true },
    { points: [[60, 400], [60, 446]], label: 'asks', at: [60, 426] },
  ],
}
const mapWide = (p) => over(chart(shop, p), tag(740, 40, p) + tag(1028, 52, p))
const mapTall = (p) => over(chart(tall, p), tag(186, 316, p) + tag(186, 446, p))
const move = ['Move to the new card provider', '11 to 22 January', ['Payments', 'Card provider']]
const returned = (size, phone, p) => {
  const cut = { ...plan, sections: plan.sections.slice(0, 1), focus: move[0] }
  return gantt({ ...cut, size, phone }, p)
}
const map = (theme, p) => page('Arriving at the shop from a task', [
  { size: 'colors', note: 'After clicking “Move to the new card provider”. Chosen: the map, with both parts tagged', html: came(...move, figure({ theme, title: 'Shop', map: mapWide(p) })) },
  { size: 'phone', note: 'Phone, 328 px column', html: came(...move, figure({ theme, title: 'Shop', map: mapTall(p) })) },
  { size: 'colors', note: 'After “Return to Checkout rebuild”: the same task, with keyboard focus (first section shown)', html: figure({ theme, title: 'Checkout rebuild', map: returned(1088, false, p) }) },
], theme)
export const sample = map('light', light)
export const inDark = map('dark', dark)

/** The other option: straight inside Payments. */
const people = (w) => [
  { id: 'orders', label: 'Orders', short: ['Orders'], outside: true, w, h: 48 },
  { id: 'payments', label: 'Payments', short: ['Payments'], w, h: 48 },
  { id: 'bank', label: 'Card provider', short: ['Card', 'provider'], kind: 'external', w, h: 48 },
]
const reply = { reply: true }
const rows = [
  { from: 'orders', to: 'payments', text: 'Charge for order' },
  { from: 'payments', to: 'bank', text: 'Charge $42' },
  { block: 'alt', branches: [
    { text: 'Approved', rows: [{ from: 'bank', to: 'payments', text: 'Approved', ...reply }, { from: 'payments', to: 'orders', text: 'Paid', ...reply }] },
    { text: 'Declined', rows: [{ from: 'bank', to: 'payments', text: 'Declined', ...reply }] },
  ] },
]
const legend = ['message', 'reply', 'external']
const inWide = drawing({ people: people(160), rows, still: true, size: 1088, x: { orders: 180, payments: 544, bank: 908 }, legend, ink: light, label: 'Inside Payments' })
const inTall = drawing({ people: people(104), rows, still: true, size: 328, x: { orders: 54, payments: 164, bank: 272 }, heads: 'names', nameWidth: 100, inset: 1, pitch: 46, legend, ink: light, label: 'Inside Payments, phone' })
const gap = (drawn, by) => drawn.replace(/ height="(\d[\d.]*)" viewBox="0 0 ([\d.]+) [\d.]+"/, (_, h, w) => ` height="${+h + by}" viewBox="0 -${by} ${w} ${+h + by}"`)
export const inside = page('Arriving straight inside Payments, not chosen', [
  { size: 'colors', note: 'Not chosen: straight inside Payments. The part being changed is the page itself, so only the card provider can carry a tag', html: came(...move, figure({ path: ['Shop', 'Payments'], map: over(inWide, tag(988, 14, light)) })) },
  { size: 'phone', note: 'Phone, 328 px column', html: came(...move, figure({ path: ['Shop', 'Payments'], map: gap(over(inTall, tag(328, -9, light, 326)), 24) })) },
])

/** A diagram that plays, stopped where the reader arrives. Relay draws it. */
const graph = `flowchart LR
  shop[Checkout] --> orders[Orders]
  orders --> pay[Payments]
  pay --> bank[Card provider]
  orders --> db[(Order history)]
  orders -.-> mail[Email]

  %%@relay 1
  %%@view shop "Shop"
  %%@kind mail worker
  %%@kind bank external
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order 1042"
  %%@step ask "Orders asks Payments to charge the card"
  %%@send orders -> pay "Charge $42"
  %%@state orders waiting "For Payments"
  %%@step charge "Payments asks the card provider"
  %%@send pay -> bank "Charge $42"
  %%@state pay waiting "For the bank"
`
function must(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics ?? result, null, 1))
  return result.value
}
const paused = (told) => controls(told).replace('M3 2H7V14H3ZM10 2H14V14H10Z', 'M3 2L14 8L3 14Z').replace('<span>Pause</span>', '<span>Play from start</span>')
async function stopped(layout, p) {
  const drawn = must(renderSvg(must(await compile(graph)), { theme: 'light', layout, step: 'order' }))
  const tags = ['orders', 'mail'].map((id) => {
    const [, x, y, rest] = drawn.match(new RegExp(`data-node="${id}"[^>]*translate\\(([\\d.]+) ([\\d.]+)\\)">(.*?)</g></g>`))
    return tag(+x + +rest.match(/<rect[^>]* width="([\d.]+)"/)[1], +y, p, layout === 'compact' ? 328 : Infinity)
  })
  return over(drawn, tags.join(''))
}
const told = {
  position: 'Preview · Step 1 of 3', time: '3.20 / 9.60 s', caption: 'A customer places an order',
  messages: [['Checkout → Orders · Order 1042', 'Arrived']],
  steps: [{ name: 'Order', progress: 1, current: true }, { name: 'Ask', progress: 0 }, { name: 'Charge', progress: 0 }],
}
const email = ['Email order updates', '28 January to 3 February', ['Orders', 'Email']]
export const story = page('Arriving at a diagram that plays', [
  { size: 'colors', note: 'After clicking “Email order updates”. The story waits at its first step', html: came(...email, figure({ title: 'Shop', map: await stopped('wide', light), controls: paused(told) })) },
  { size: 'phone', note: 'Phone, opened on the full map instead of one step', html: came(...email, figure({ title: 'Shop', map: await stopped('compact', light), scope: 'Focus on step · 2 of 6 parts', controls: paused(told) })) },
])

/** The approved state drawing, with the same tags. */
const [lifeWide, lifeTall] = [...order.matchAll(/<div class="relay-map">(<svg.*?<\/svg>)<\/div>/gs)].map(([, drawn]) => drawn)
const onState = (drawn, names, p) => over(drawn, names.map((name) => {
  const all = [...drawn.slice(0, drawn.indexOf(`>${name}</text>`)).matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">(?:<g class="shell">)?<rect [^>]*?width="([\d.]+)" height="52"/g)].at(-1)
  return tag(+all[1] + +all[3], +all[2], p, +drawn.match(/ width="(\d+)"/)[1])
}).join(''))
const refund = ['Refunds in one click', '3 to 21 May', ['Paid', 'Refunded']]
const toldState = {
  position: 'Paused · Step 2 of 4', time: '5.60 / 13.20 s', caption: 'The card is approved, so the order is paid',
  messages: [['Placed → Paid · card approved', 'Now: Paid']],
  steps: [{ name: 'Place', progress: 1 }, { name: 'Pay', progress: 1, current: true }, { name: 'Pack', progress: 0 }, { name: 'Deliver', progress: 0 }],
}
const resumed = paused(toldState).replace('Play from start', 'Continue')
const fromYear = (html) => came(...refund, html, ' in Orders').replace('Return to Checkout rebuild', 'Return to A new shop')
export const state = page('Arriving at a state diagram', [
  { size: 'colors', note: 'After clicking “Refunds in one click”, which changes two states of an order', html: fromYear(figure({ path: ['Shop', 'Orders'], map: onState(lifeWide, ['Paid', 'Refunded'], light), controls: resumed })) },
  { size: 'phone', note: 'Phone, whole map', html: fromYear(figure({ path: ['Shop', 'Orders'], map: onState(lifeTall, ['Paid', 'Refunded'], light), scope: 'Focus on step · 2 of 6 parts', controls: resumed })) },
])
