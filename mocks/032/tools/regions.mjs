/** The rest of a state diagram: a state with others inside, two things at once, splitting and joining, notes. Disposable. */
import { dark, light, text } from '../../../dist/render/ink.js'
import { offset } from '../../../dist/render/parts.js'
import { board, controls, figure } from './page.mjs'
import { link, noted } from './flowchart.mjs'
import { choice, finish, start, state } from './states.mjs'
import { svg } from './sequence.mjs'
import { key } from './rows.mjs'

/** A bar across the flow, a little longer than the links that meet it, so it doesn't look like a rule. While some of its branches are still busy it says how many have arrived. */
function bar({ x, y, w, h, waits, at }, p) {
  const color = waits ? p.action : p.stroke
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${color}"/>` + (waits ? `<circle cx="${at[0]}" cy="${at[1] - 4}" r="4.5" fill="${p.action}"/>` + text(waits, at[0] + 10, at[1], p.action, 650) : '')
}
/** A state that holds others. It turns blue while the order is inside, and the state inside says "Now". */
function holder({ x, y, w, h, label, now, regions }, p, by) {
  const box = `x="${x}" y="${y}" width="${w}" height="${h}" rx="7"`
  return (
    offset('rect', box, by, p.workGround, 'none', `stroke="${now ? p.action : p.border}" stroke-width="${now ? 1.75 : 1}"`) + text(label, x + 12, y + 21, p.heading, 650, 14) +
    regions.map((r, i) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="7" fill="none" stroke="${p.border}"/>` + text(`Together, ${i + 1} of ${regions.length}`, r.x + 12, r.y + 19, p.heading)).join('')
  )
}
const sketch = (p, joins) => {
  const pair = '<path d="M17 4H28M17 16H28" /><path d="M2 10H13"/>'
  return `<g ${joins ? 'transform="translate(30 0) scale(-1 1)"' : ''} stroke="${p.stroke}" stroke-width="1.5" fill="none" stroke-linecap="round">${pair}<rect x="13" y="0" width="4" height="20" rx="1.5" fill="${p.stroke}" stroke="none"/></g>`
}
const legend = (p) => [
  [start(10, 10, p), 'starts here', 20], [finish(10, 10, p), 'ends here', 20],
  [`<g transform="translate(10 10) scale(.7)">${choice(0, 0, p)}</g>`, 'one or the other', 20],
  [sketch(p), 'all of them start'], [sketch(p, true), 'waits for all of them'],
]
function drawing({ size, bottom, box, states, links, bars, notes, dots, label }, p) {
  const below = key(legend(p), bottom, size, p)
  return svg(
    holder(box, p, size < 480 ? 6 : 9) + links.map((l) => link({ tone: 'rest', ...l }, p)).join('') + bars.map((b) => bar(b, p)).join('') +
      states.map((s) => state(s, p)).join('') + notes.map((n) => noted(n, p)).join('') + dots(p) + below.markup,
    size, below.height, p, label,
  )
}
const plain = { ends: ['none', 'none'], dotted: true }

function wide(moment, p) {
  const joining = moment === 'joining', now = { tone: 'now' }, inside = !joining && now, on = 'workGround'
  return drawing({
    size: 1088, bottom: 456, label: 'An order with two things at once, wide',
    box: { x: 560, y: 24, w: 476, h: 246, label: 'Shipping', now: !joining, regions: [{ x: 572, y: 62, w: 452, h: 92 }, { x: 572, y: 166, w: 452, h: 92 }] },
    states: [
      { x: 56, y: 142, w: 132, name: 'Placed' },
      { x: 340, y: 90, w: 144, name: 'Charging', now: joining }, { x: 340, y: 194, w: 144, name: 'Packing' },
      { x: 624, y: 90, w: 164, name: 'On its way', now: !joining }, { x: 848, y: 90, w: 162, name: 'At the door' },
      { x: 624, y: 194, w: 164, name: 'Invoice due', now: !joining }, { x: 848, y: 194, w: 162, name: 'Invoice sent' },
      { x: 147, y: 340, w: 150, name: 'Refunded' }, { x: 785, y: 340, w: 150, name: 'Delivered' },
    ],
    bars: [{ x: 309, y: 98, w: 6, h: 140 }, { x: 509, y: 98, w: 6, h: 140, waits: joining && '1 of 2 here', at: [476, 258] }],
    notes: [{ x: 56, y: 62, w: 136, lines: ['Can still be', 'cancelled for free'] }, { x: 590, y: 340, w: 134, lines: ['Can be returned', 'for 30 days'] }],
    links: [
      { points: [[35, 168], [56, 168]] }, { points: [[188, 168], [207, 168]] },
      { points: [[122, 114], [122, 142]], ...plain }, { points: [[724, 366], [785, 366]], ...plain },
      { points: [[237, 168], [309, 168]], label: 'in stock', at: [269, 158] },
      { points: [[222, 183], [222, 340]], label: 'sold out', at: [222, 264] },
      { points: [[315, 116], [340, 116]] }, { points: [[315, 220], [340, 220]] },
      { points: [[joining ? 490 : 484, 116], [509, 116]] }, { points: [[484, 220], [509, 220]], ...(joining && now), dot: true },
      { points: [[515, 168], [560, 168]], ...inside, dot: true },
      { points: [[599, 116], [624, 116]], ...inside, on }, { points: [[599, 220], [624, 220]], ...inside, on },
      { points: [[joining ? 788 : 794, 116], [848, 116]], dot: joining }, { points: [[joining ? 788 : 794, 220], [848, 220]], dot: joining },
      { points: [[860, 270], [860, 340]], dot: true, label: 'arrives', at: [860, 312] },
      { points: [[935, 366], [991, 366]] },
      { points: [[222, 392], [222, 426], [1000, 426], [1000, 375]], dot: true },
    ],
    dots: (c) => start(28, 168, c) + choice(222, 168, c) + start(592, 116, c) + start(592, 220, c) + finish(1000, 366, c),
  }, p)
}
function phone(p) {
  const now = { tone: 'now' }, on = 'workGround', c = 108
  return drawing({
    size: 328, bottom: 1010, label: 'An order with two things at once, phone',
    box: { x: 2, y: 356, w: 274, h: 484, label: 'Shipping', now: true, regions: [{ x: 10, y: 390, w: 258, h: 214 }, { x: 10, y: 616, w: 258, h: 214 }] },
    states: [
      { x: 42, y: 44, w: 132, name: 'Placed' }, { x: 184, y: 116, w: 142, name: 'Refunded' },
      { x: 2, y: 234, w: 134, name: 'Charging' }, { x: 142, y: 234, w: 134, name: 'Packing' },
      { x: 26, y: 452, w: 164, name: 'On its way', now: true }, { x: 26, y: 538, w: 164, name: 'At the door' },
      { x: 26, y: 678, w: 164, name: 'Invoice due', now: true }, { x: 26, y: 764, w: 164, name: 'Invoice sent' },
      { x: 34, y: 892, w: 144, name: 'Delivered' },
    ],
    bars: [{ x: 47, y: 204, w: 184, h: 6 }, { x: 47, y: 314, w: 184, h: 6 }],
    notes: [{ x: 194, y: 28, w: 128, lines: ['Can still be', 'cancelled for', 'free'] }, { x: 194, y: 883, w: 98, lines: ['Can be', 'returned for', '30 days'] }],
    links: [
      { points: [[c, 19], [c, 44]] }, { points: [[c, 96], [c, 127]] },
      { points: [[174, 70], [194, 70]], ...plain }, { points: [[178, 918], [194, 918]], ...plain },
      { points: [[123, 142], [184, 142]], label: 'sold out', at: [149, 131] },
      { points: [[c, 157], [c, 204]], label: 'in stock', at: [c, 180] },
      { points: [[69, 210], [69, 234]] }, { points: [[209, 210], [209, 234]] },
      { points: [[69, 286], [69, 314]] }, { points: [[209, 286], [209, 314]] },
      { points: [[c, 320], [c, 356]], ...now, dot: true },
      { points: [[c, 429], [c, 452]], ...now, on }, { points: [[c, 510], [c, 538]] },
      { points: [[c, 655], [c, 678]], ...now, on }, { points: [[c, 736], [c, 764]] },
      { points: [[c, 840], [c, 892]], dot: true, label: 'arrives', at: [c, 870] },
      { points: [[c, 944], [c, 971]] },
      { points: [[306, 168], [306, 980], [117, 980]], dot: true },
    ],
    dots: (q) => start(c, 12, q) + choice(c, 142, q) + start(c, 422, q) + start(c, 648, q) + finish(c, 980, q),
  }, p)
}
const steps = (current) => ['Place', 'Pay and pack', 'Ship', 'Deliver'].map((name, i) => ({ name, progress: i <= current ? 1 : 0, current: i === current }))
const shipping = {
  position: 'Playing · Step 3 of 4', time: '7.40 / 11.60 s', caption: 'The parcel leaves, and the invoice is due',
  messages: [['Charging and Packing → Shipping', 'Now: On its way and Invoice due']], steps: steps(2),
}
const joining = {
  position: 'Playing · Step 2 of 4', time: '5.10 / 11.60 s', caption: 'Packed, but the card isn’t charged yet',
  messages: [['Packing → waits for all of them', 'Now: Charging']], steps: steps(1),
}
const path = ['Shop', 'Orders']
const page = (theme, p) => board('An order with two things at once', [
  { size: 'colors', note: 'Desktop, 1088 px column. The order is inside Shipping, in two states at once', html: figure({ theme, path, map: wide('shipping', p), controls: controls(shipping) }) },
  { size: 'phone', note: 'Phone, 328 px column, whole map', html: figure({ theme, path, map: phone(p), controls: controls(shipping) }) },
  { size: 'colors', note: 'One step earlier. One of two branches has arrived where they join', html: figure({ theme, path, map: wide('joining', p), controls: controls(joining) }) },
], theme)
export const sample = page('light', light)
export const inDark = page('dark', dark)
