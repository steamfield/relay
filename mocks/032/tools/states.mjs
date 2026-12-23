/** State diagrams: an order's life, with the state it is in now. Placed by hand. Disposable. */
import { light, text } from '../../../dist/render/ink.js'
import { offset } from '../../../dist/render/parts.js'
import { board, controls, figure } from './page.mjs'
import { group, link } from './flowchart.mjs'
import { svg } from './sequence.mjs'

/** A state. The room for "Now" is always kept, so nothing moves when the order gets here. */
export function state({ x, y, w, h = 52, name, note, now }, p) {
  const box = `width="${w}" height="${h}" rx="14"`
  const line = `stroke="${now ? p.action : p.stroke}" stroke-width="${now ? 1.75 : 1.25}"`
  const middle = h / 2 + (note ? -4 : 5)
  return (
    `<g transform="translate(${x} ${y})">` +
    (now ? offset('rect', box, 6, p.action, p.face, line, true) : `<rect ${box} fill="${p.face}" ${line}/>`) +
    text(name, 16, middle, p.ink, 650, 15) +
    (note ? text(note, 16, middle + 18, p.muted) : '') +
    (now ? `<circle cx="${w - 48}" cy="${middle - 5}" r="4.5" fill="${p.action}"/>` + text('Now', w - 38, middle, p.action, 650) : '') +
    '</g>'
  )
}
export const start = (x, y, p) => `<circle cx="${x}" cy="${y}" r="7" fill="${p.stroke}"/>`
export const finish = (x, y, p) => `<circle cx="${x}" cy="${y}" r="9" fill="${p.face}" stroke="${p.stroke}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="4.5" fill="${p.stroke}"/>`
export const choice = (x, y, p) => `<path d="M${x - 15} ${y}L${x} ${y - 15}L${x + 15} ${y}L${x} ${y + 15}Z" fill="${p.tint}" stroke="${p.stroke}" stroke-width="1.25"/>`

const words = { start: ['starts here', 72], finish: ['ends here', 64], choice: ['one or the other', 104] }
export function legend(names, y, size, p) {
  let x = 14, row = y, out = ''
  for (const name of names) {
    const [label, room] = words[name]
    if (x > 14 && x + 32 + room > size - 4) (x = 14), (row += 30)
    out += { start, finish, choice: (a, b, c) => `<g transform="translate(${a} ${b}) scale(.7)">${choice(0, 0, c)}</g>` }[name](x + 10, row + 10, p) + text(label, x + 30, row + 15, p.heading)
    x += 50 + room
  }
  return { markup: out, height: row + 34 }
}

export function life({ size, bottom, groups = [], states, links, marks, keys = ['start', 'finish', 'choice'], label }, p) {
  const key = legend(keys, bottom, size, p)
  return svg(
    groups.map((g) => group(g, p, size < 480 ? 6 : 9)).join('') + links.map((l) => link({ tone: 'rest', ...l }, p)).join('') +
      states.map((s) => state(s, p)).join('') + marks(p) + key.markup,
    size, key.height, p, label,
  )
}

const wide = {
  size: 1088, bottom: 336, label: 'An order, wide',
  groups: [{ x: 606, y: 34, w: 456, h: 134, label: 'Shipping', depth: 0 }],
  states: [
    { x: 62, y: 84, w: 134, name: 'Placed' }, { x: 312, y: 84, w: 134, name: 'Paid', now: true },
    { x: 666, y: 84, w: 142, name: 'Packing' }, { x: 868, y: 84, w: 168, name: 'On its way' },
    { x: 872, y: 230, w: 150, name: 'Delivered' }, { x: 444, y: 230, w: 150, name: 'Refunded' },
  ],
  links: [
    { points: [[35, 110], [62, 110]] },
    { points: [[196, 110], [312, 110]], tone: 'now', dot: true, label: 'card approved', at: [252, 100] },
    { points: [[452, 110], [504, 110]] },
    { points: [[534, 110], [606, 110]], label: 'in stock', at: [568, 100] },
    { points: [[519, 125], [519, 230]], label: 'sold out', at: [519, 182] },
    { points: [[639, 110], [666, 110]], on: 'workGround' },
    { points: [[808, 110], [868, 110]], dot: true },
    { points: [[947, 168], [947, 230]], dot: true, label: 'arrives', at: [947, 206] },
    { points: [[1022, 256], [1046, 256]] },
    { points: [[519, 282], [519, 312], [1055, 312], [1055, 265]], dot: true },
  ],
  marks: (p) => start(28, 110, p) + choice(519, 110, p) + start(632, 110, p) + finish(1055, 256, p),
}
const phone = {
  size: 328, bottom: 712, label: 'An order, phone',
  groups: [{ x: 2, y: 314, w: 250, h: 236, label: 'Shipping', depth: 0 }],
  states: [
    { x: 25, y: 44, w: 150, name: 'Placed' }, { x: 25, y: 154, w: 150, name: 'Paid', now: true },
    { x: 25, y: 380, w: 150, name: 'Packing' }, { x: 25, y: 474, w: 168, name: 'On its way' },
    { x: 25, y: 600, w: 150, name: 'Delivered' }, { x: 196, y: 228, w: 128, h: 52, name: 'Refunded' },
  ],
  links: [
    { points: [[100, 19], [100, 44]] },
    { points: [[100, 96], [100, 154]], tone: 'now', dot: true, label: 'card approved', at: [100, 128] },
    { points: [[100, 212], [100, 239]] },
    { points: [[115, 254], [196, 254]], label: 'sold out', at: [152, 245] },
    { points: [[100, 269], [100, 314]], label: 'in stock', at: [100, 294] },
    { points: [[100, 357], [100, 380]] },
    { points: [[100, 432], [100, 474]], dot: true },
    { points: [[100, 550], [100, 600]], dot: true, label: 'arrives', at: [100, 580] },
    { points: [[100, 652], [100, 679]] },
    { points: [[288, 280], [288, 688], [109, 688]], dot: true },
  ],
  marks: (p) => start(100, 12, p) + choice(100, 254, p) + start(100, 350, p) + finish(100, 688, p),
}
const story = {
  position: 'Playing · Step 2 of 4', time: '5.60 / 13.20 s', caption: 'The card is approved, so the order is paid',
  messages: [['Placed → Paid · card approved', 'Now: Paid']],
  steps: [{ name: 'Place', progress: 1 }, { name: 'Pay', progress: 1, current: true }, { name: 'Pack', progress: 0 }, { name: 'Deliver', progress: 0 }],
}
export const sample = board('An order’s life', [
  { size: 'colors', note: 'Desktop, 1088 px column', html: figure({ path: ['Shop', 'Orders'], map: life(wide, light), controls: controls(story) }) },
  { size: 'phone', note: 'Phone, 328 px column, whole map', html: figure({ path: ['Shop', 'Orders'], map: life(phone, light), controls: controls(story) }) },
])
