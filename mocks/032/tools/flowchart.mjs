/** Flowchart shapes, link ends and notes Relay doesn't draw yet, placed by hand. Disposable. */
import { dark, light, text } from '../../../dist/render/ink.js'
import { offset } from '../../../dist/render/parts.js'
import { glyphs } from '../../../dist/render/glyphs.js'
import { board, figure } from './page.mjs'
import { drawing, svg } from './sequence.mjs'

const weight = 'stroke-width="1.25"'

/** Outline of each shape in a w by h box. */
const outlines = {
  square: (w, h) => ['rect', `width="${w}" height="${h}" rx="4"`],
  round: (w, h) => ['rect', `width="${w}" height="${h}" rx="14"`],
  pill: (w, h) => ['rect', `width="${w}" height="${h}" rx="${h / 2}"`],
  diamond: (w, h) => ['path', `d="M0 ${h / 2}L${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}Z"`],
  cylinder: (w, h) => ['path', `d="M0 7C0 -2 ${w} -2 ${w} 7V${h - 7}c0 9 -${w} 9 -${w} 0Z"`],
  pipe: (w, h) => ['path', `d="M7 0H${w - 7}c9 0 9 ${h} 0 ${h}H7c-9 0 -9 -${h} 0 -${h}Z"`],
  slanted: (w, h) => ['path', `d="M16 0H${w}L${w - 16} ${h}H0Z"`],
  circle: (w, h) => ['circle', `cx="${w / 2}" cy="${h / 2}" r="${h / 2}"`],
  hexagon: (w, h) => ['path', `d="M16 0H${w - 16}L${w} ${h / 2}L${w - 16} ${h}H16L0 ${h / 2}Z"`],
  document: (w, h) => ['path', `d="M0 4q0 -4 4 -4H${w - 4}q4 0 4 4V${h - 6}C${w * 0.72} ${h - 18} ${w * 0.32} ${h + 10} 0 ${h - 4}Z"`],
}
const centered = new Set(['pill', 'diamond', 'slanted', 'circle', 'ring', 'hexagon'])

/** One part. `color` is its job color, printed the way a plain drawing prints it. */
export function part(n, p) {
  const { x, y, w, h, shape = 'square', lines, color } = n
  const [tag, box] = outlines[{ stacked: 'square', framed: 'square', ring: 'circle' }[shape] ?? shape](w, h)
  const line = `stroke="${p.stroke}" stroke-width="${n.inside ? 2 : 1.25}" stroke-linejoin="round"`
  const fill = shape === 'diamond' ? p.tint : p.face
  let out = ''
  // More of the same sit behind, up and right, because down and right is where job colors print.
  if (shape === 'stacked') for (const by of [10, 5]) out += `<${tag} ${box} transform="translate(${by} ${-by})" fill="${p.face}" ${line}/>`
  out += color ? offset(tag, box, 6, p[color], fill, line) : `<${tag} ${box} fill="${fill}" ${line}/>`
  if (shape === 'cylinder') out += `<path d="M0 7c0 9 ${w} 9 ${w} 0" fill="none" ${line}/>`
  // A second complete outline, for an end point and for a step described elsewhere.
  if (shape === 'ring') out += `<circle cx="${w / 2}" cy="${h / 2}" r="${h / 2 - 5}" fill="none" ${line}/>`
  if (shape === 'framed') out += `<rect x="5" y="5" width="${w - 10}" height="${h - 10}" rx="2" fill="none" ${line}/>`
  if (shape === 'pipe') out += `<path d="M${w - 7} 0c-9 0 -9 ${h} 0 ${h}" fill="none" ${line}/>`
  if (n.kind === 'external') {
    let d = ''
    for (let i = 0; i < w + h; i += 7) {
      const from = Math.max(2, i - h + 2), to = Math.min(i - 2, w - 2)
      if (to > from) d += `M${from} ${i - from}L${to} ${i - to}`
    }
    out += `<path d="${d}" stroke="${p.hatch}" stroke-width=".8"/>`
  }
  const role = n.kind ? 24 : 0
  const block = lines.length * 20 + (n.inside ? 26 : 0)
  const first = (h - block) / 2 + 15 + (shape === 'cylinder' ? 5 : shape === 'document' ? -4 : 0)
  if (role) out += `<path transform="translate(14 ${first - 14})" d="${glyphs[n.kind]}" fill="none" stroke="${p.ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
  const halo = n.kind === 'external' ? `paint-order="stroke" stroke="${p.face}" stroke-width="3" stroke-linejoin="round"` : ''
  const middle = centered.has(shape)
  out += lines.map((l, i) => text(l, middle ? w / 2 : 14 + role, first + i * 20, p.ink, 650, 15, `${middle ? 'text-anchor="middle"' : ''} ${halo}`)).join('')
  if (n.inside)
    out += text(n.inside, 14, h - 14, p.action, 650) + `<path transform="translate(${w - 30} ${h - 27})" d="${glyphs.inside}" fill="none" stroke="${p.action}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
  return `<g transform="translate(${x} ${y})">${out}</g>`
}

export function noted(n, p) {
  const { x, y, w, lines } = n, h = 16 + lines.length * 18
  return (
    `<path d="M${x} ${y}H${x + w - 12}L${x + w} ${y + 12}V${y + h}H${x}Z" fill="${p.tint}" stroke="${p.border}" stroke-linejoin="round"/>` +
    `<path d="M${x + w - 12} ${y}V${y + 12}H${x + w}" fill="none" stroke="${p.border}" stroke-linejoin="round"/>` +
    lines.map((l, i) => text(l, x + 12, y + 21 + i * 18, p.ink)).join('')
  )
}

/** How far the line stops short of the part, so an end never sits on top of it. */
const room = { arrow: 7, open: 1, circle: 9, cross: 5, none: 0 }
function end(kind, x, y, angle, color, p) {
  const at = `transform="translate(${x} ${y}) rotate(${angle})"`
  if (kind === 'arrow') return `<path ${at} d="M0 0L-9 -5V5Z" fill="${color}"/>`
  if (kind === 'open') return `<path ${at} d="M-8 -5L0 0L-8 5" fill="none" stroke="${color}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>`
  if (kind === 'circle') return `<circle ${at} cx="-5" r="4" fill="${p.paper}" stroke="${color}" stroke-width="1.6"/>`
  if (kind === 'cross') return `<path ${at} d="M-14 -5L-4 5M-14 5L-4 -5" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`
  return ''
}

/** A link through square corners, rounded like Relay's. `ends` is [start, finish]. */
export function link({ points, ends = ['none', 'arrow'], label, at, dotted, later, heavy, tone, dot, on = 'paper' }, p) {
  // In a story a link rests in a lighter line, and the one this step uses is action blue.
  const color = tone ? { rest: p.line, now: p.action }[tone] : later ? p.laterLine : heavy ? p.ink : p.stroke
  const dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
  const turn = ([x, y]) => (Math.atan2(y, x) * 180) / Math.PI
  const go = points.map((q) => [...q])
  const [sx, sy] = dir(points[0], points[1]), [fx, fy] = dir(points.at(-2), points.at(-1))
  go[0] = [points[0][0] + sx * room[ends[0]], points[0][1] + sy * room[ends[0]]]
  go[go.length - 1] = [points.at(-1)[0] - fx * room[ends[1]], points.at(-1)[1] - fy * room[ends[1]]]
  let d = `M${go[0].join(' ')}`
  for (let i = 1; i < go.length - 1; i++) {
    const [bx, by] = dir(go[i], go[i - 1]), [ax, ay] = dir(go[i], go[i + 1])
    d += `L${go[i][0] + bx * 10} ${go[i][1] + by * 10}Q${go[i].join(' ')} ${go[i][0] + ax * 10} ${go[i][1] + ay * 10}`
  }
  d += `L${go.at(-1).join(' ')}`
  return (
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${tone === 'now' ? 2.5 : heavy ? 2 : 1.5}" ${dotted ? 'stroke-dasharray="4 5" stroke-linecap="round"' : ''}/>` +
    end(ends[0], ...points[0], turn([-sx, -sy]), color, p) + end(ends[1], ...points.at(-1), turn([fx, fy]), color, p) +
    (dot ? `<circle cx="${points[0][0]}" cy="${points[0][1]}" r="2.75" fill="${color}"/>` : '') +
    (label ? text(label, ...at, tone === 'now' ? p.action : p.muted, 600, 12, `text-anchor="middle" paint-order="stroke" stroke="${p[on]}" stroke-width="5" stroke-linejoin="round"`) : '')
  )
}

const swatches = {
  service: ['does work', 66], decision: ['decides', 50], store: ['keeps data', 70], later: ['background work', 106],
  external: ['someone else’s', 96], deferred: ['without waiting', 98],
}
export function legend(names, y, size, p) {
  let x = 14, row = y, out = ''
  for (const name of names) {
    const [label, width] = swatches[name]
    if (x > 14 && x + 40 + width > size - 4) (x = 14), (row += 32)
    const line = `stroke="${p.stroke}" ${weight}`, plate = 'width="30" height="20" rx="3"'
    const mark = {
      service: () => `<rect fill="${p.face}" ${line} ${plate}/>`,
      decision: () => `<path fill="${p.tint}" ${line} d="M0 10L15 0L30 10L15 20Z"/>`,
      store: () => offset('path', 'd="M0 4C0 -1 30 -1 30 4V17c0 5 -30 5 -30 0Z"', 4, p.store, p.face, line) + `<path fill="none" ${line} d="M0 4c0 5 30 5 30 0"/>`,
      later: () => offset('rect', plate, 4, p.later, p.face, line),
      external: () => `<rect fill="${p.face}" ${line} ${plate}/><path fill="none" stroke="${p.hatch}" d="M2 9L9 2M2 16L16 2M6 18L22 2M13 18L28 3M20 18L28 10"/>`,
      deferred: () => `<path d="M0 10H23" fill="none" stroke="${p.laterLine}" stroke-width="1.5" stroke-dasharray="4 5" stroke-linecap="round"/><path d="M30 10l-8 -4.5v9Z" fill="${p.laterLine}"/>`,
    }[name]()
    out += `<g transform="translate(${x} ${row})">${mark}${text(label, 40, 15, p.heading)}</g>`
    x += 60 + width
  }
  return { markup: out, height: row + 34 }
}

/** A group. Only the outermost has a ground, so nesting never piles up color. */
export function group({ x, y, w, h, label, depth }, p, by) {
  const box = `x="${x}" y="${y}" width="${w}" height="${h}" rx="7"`, line = `stroke="${p.border}"`
  return (depth ? `<rect ${box} fill="none" ${line}/>` : offset('rect', box, by, p.workGround, 'none', line)) + text(label, x + 12, y + 21, p.heading, 650, 14)
}

export function chart({ parts, notes = [], links, groups = [], size, bottom, keys, label }, p) {
  const key = legend(keys, bottom, size, p)
  return svg(groups.map((g) => group(g, p, size < 480 ? 6 : 9)).join('') + links.map((l) => link(l, p)).join('') + parts.map((n) => part(n, p)).join('') + notes.map((n) => noted(n, p)).join('') + key.markup, size, key.height, p, label)
}

const keys = ['service', 'decision', 'store', 'later', 'external', 'deferred']
const both = ['arrow', 'arrow'], none = ['none', 'none']
export const wide = {
  size: 1088, bottom: 470, keys, label: 'From payment to parcel, wide',
  parts: [
    { shape: 'pill', x: 24, y: 78, w: 140, h: 48, lines: ['Checkout'] },
    { x: 236, y: 60, w: 200, h: 84, lines: ['Payments'], inside: '5 messages' },
    { shape: 'diamond', x: 506, y: 52, w: 132, h: 100, lines: ['Paid?'] },
    { shape: 'pipe', x: 712, y: 74, w: 140, h: 56, lines: ['To pack'], color: 'later' },
    { shape: 'stacked', x: 914, y: 74, w: 140, h: 56, lines: ['Packers'] },
    { shape: 'slanted', x: 484, y: 236, w: 176, h: 60, lines: ['Ask for', 'another card'] },
    { shape: 'pill', x: 502, y: 376, w: 140, h: 48, lines: ['Cancelled'] },
    { shape: 'document', x: 712, y: 236, w: 140, h: 64, lines: ['Label'] },
    { shape: 'cylinder', x: 914, y: 232, w: 140, h: 68, lines: ['Stock'], color: 'store' },
    { x: 712, y: 372, w: 140, h: 56, lines: ['Courier'], kind: 'external' },
  ],
  notes: [{ x: 24, y: 238, w: 214, lines: ['A declined card can be', 'tried again for 3 days'] }],
  links: [
    { points: [[164, 102], [236, 102]] },
    { points: [[436, 102], [506, 102]] },
    { points: [[638, 102], [712, 102]], dotted: true, later: true, label: 'yes', at: [672, 92] },
    { points: [[859, 102], [914, 102]], dotted: true, later: true },
    { points: [[572, 152], [572, 236]], label: 'no', at: [572, 194] },
    { points: [[492, 266], [390, 266], [390, 144]], label: 'try again', at: [390, 210] },
    { points: [[572, 296], [572, 376]], ends: ['none', 'cross'], label: '3 tries', at: [572, 338] },
    { points: [[944, 130], [944, 186], [782, 186], [782, 236]], label: 'prints', at: [864, 190] },
    { points: [[1010, 130], [1010, 232]], ends: both, label: 'reserves', at: [1010, 186] },
    { points: [[782, 294], [782, 372]], ends: ['none', 'circle'], label: 'handed to', at: [782, 336] },
    { points: [[238, 266], [284, 266], [284, 144]], ends: none, dotted: true },
  ],
}
export const narrow = {
  size: 328, bottom: 768, keys, label: 'From payment to parcel, phone',
  parts: [
    { shape: 'pill', x: 22, y: 10, w: 140, h: 44, lines: ['Checkout'] },
    { x: 6, y: 94, w: 172, h: 80, lines: ['Payments'], inside: '5 messages' },
    { shape: 'diamond', x: 30, y: 214, w: 124, h: 92, lines: ['Paid?'] },
    { shape: 'pipe', x: 22, y: 360, w: 140, h: 52, lines: ['To pack'], color: 'later' },
    { shape: 'stacked', x: 22, y: 472, w: 140, h: 52, lines: ['Packers'] },
    { shape: 'slanted', x: 192, y: 230, w: 134, h: 60, lines: ['Ask for', 'another card'] },
    { shape: 'pill', x: 199, y: 362, w: 120, h: 44, lines: ['Cancelled'] },
    { shape: 'document', x: 22, y: 574, w: 140, h: 60, lines: ['Label'] },
    { shape: 'cylinder', x: 206, y: 570, w: 108, h: 64, lines: ['Stock'], color: 'store' },
    { x: 22, y: 690, w: 140, h: 52, lines: ['Courier'], kind: 'external' },
  ],
  notes: [{ x: 200, y: 84, w: 122, lines: ['A declined', 'card can be', 'tried again', 'for 3 days'].slice(0, 4) }],
  links: [
    { points: [[92, 54], [92, 94]] },
    { points: [[92, 174], [92, 214]] },
    { points: [[92, 306], [92, 360]], dotted: true, later: true, label: 'yes', at: [92, 336] },
    { points: [[92, 418], [92, 462]], dotted: true, later: true },
    { points: [[154, 260], [200, 260]], label: 'no', at: [172, 250] },
    { points: [[260, 230], [260, 196], [160, 196], [160, 174]], label: 'try again', at: [222, 200] },
    { points: [[259, 290], [259, 362]], ends: ['none', 'cross'], label: '3 tries', at: [259, 328] },
    { points: [[92, 524], [92, 574]], label: 'prints', at: [92, 550] },
    { points: [[172, 496], [260, 496], [260, 570]], ends: both, label: 'reserves', at: [260, 532] },
    { points: [[92, 630], [92, 690]], ends: ['none', 'circle'], label: 'handed to', at: [92, 662] },
    { points: [[200, 130], [178, 130]], ends: none, dotted: true },
  ],
}

const people = [
  { id: 'checkout', label: 'Checkout', short: ['Checkout'], outside: true, w: 160, h: 48 },
  { id: 'payments', label: 'Payments', short: ['Payments'], w: 160, h: 48 },
  { id: 'bank', label: 'Card provider', short: ['Card', 'provider'], kind: 'external', w: 160, h: 48 },
]
const rows = [
  { from: 'checkout', to: 'payments', text: 'Pay for order' },
  { from: 'payments', to: 'bank', text: 'Charge $42' },
  { block: 'alt', branches: [
    { text: 'Approved', rows: [{ from: 'bank', to: 'payments', text: 'Approved', reply: true }, { from: 'payments', to: 'checkout', text: 'Paid', reply: true }] },
    { text: 'Declined', rows: [{ from: 'bank', to: 'payments', text: 'Declined', reply: true }] },
  ] },
]
const opened = (ink) => drawing({ people, rows, still: true, size: 720, x: { checkout: 112, payments: 360, bank: 608 }, legend: ['message', 'reply', 'external'], ink, label: 'Inside Payments' })
const first = (theme, ink) => board('New shapes, link ends, a note and a diagram inside a part', [
  { size: 'colors', note: 'Desktop, 1088 px column', html: figure({ theme, title: 'From payment to parcel', map: chart(wide, ink) }) },
  { size: 'phone', note: 'Phone, 328 px column', html: figure({ theme, title: 'From payment to parcel', map: chart(narrow, ink) }) },
  { size: 'middle', note: 'What Payments opens to', html: figure({ theme, path: ['From payment to parcel', 'Payments'], map: opened(ink) }) },
], theme)
export const sample = first('light', light)
export const inDark = first('dark', dark)

/** Groups inside groups, and a link that ends at a group. */
const nested = {
  size: 1088, bottom: 446, keys: ['service', 'store', 'later', 'deferred'], label: 'Four levels of groups, wide',
  groups: [
    { x: 200, y: 20, w: 864, h: 400, label: 'Our cloud', depth: 0 },
    { x: 224, y: 60, w: 640, h: 336, label: 'Europe', depth: 1 },
    { x: 248, y: 100, w: 400, h: 272, label: 'Shop cluster', depth: 2 },
    { x: 272, y: 238, w: 352, h: 112, label: 'Background work', depth: 3 },
  ],
  parts: [
    { shape: 'pill', x: 14, y: 154, w: 118, h: 48, lines: ['Customer'] },
    { x: 14, y: 282, w: 118, h: 52, lines: ['Status page'] },
    { x: 272, y: 150, w: 150, h: 56, lines: ['Shop'] },
    { shape: 'pipe', x: 290, y: 278, w: 140, h: 50, lines: ['Emails'], color: 'later' },
    { shape: 'square', x: 474, y: 278, w: 128, h: 50, lines: ['Mailer'], kind: 'worker', color: 'later' },
    { shape: 'cylinder', x: 690, y: 146, w: 150, h: 64, lines: ['Orders'], color: 'store' },
    { shape: 'cylinder', x: 892, y: 146, w: 150, h: 64, lines: ['Backups'], color: 'store' },
  ],
  links: [
    { points: [[132, 178], [272, 178]] },
    { points: [[422, 178], [690, 178]] },
    { points: [[848, 178], [892, 178]] },
    { points: [[412, 206], [412, 278]], dotted: true, later: true },
    { points: [[437, 303], [474, 303]], dotted: true, later: true },
    { points: [[132, 308], [248, 308]], label: 'watches', at: [166, 298] },
  ],
}
const nestedPhone = {
  size: 328, bottom: 744, keys: ['service', 'store', 'later', 'deferred'], label: 'Four levels of groups, phone',
  groups: [
    { x: 2, y: 84, w: 316, h: 640, label: 'Our cloud', depth: 0 },
    { x: 10, y: 116, w: 300, h: 500, label: 'Europe', depth: 1 },
    { x: 18, y: 148, w: 284, h: 364, label: 'Shop cluster', depth: 2 },
    { x: 26, y: 280, w: 232, h: 218, label: 'Background work', depth: 3 },
  ],
  parts: [
    { shape: 'pill', x: 14, y: 10, w: 140, h: 44, lines: ['Customer'] },
    { x: 180, y: 8, w: 134, h: 48, lines: ['Status page'] },
    { x: 75, y: 190, w: 150, h: 52, lines: ['Shop'] },
    { shape: 'pipe', x: 75, y: 324, w: 140, h: 50, lines: ['Emails'], color: 'later' },
    { x: 75, y: 426, w: 140, h: 50, lines: ['Mailer'], kind: 'worker', color: 'later' },
    { shape: 'cylinder', x: 75, y: 534, w: 150, h: 62, lines: ['Orders'], color: 'store' },
    { shape: 'cylinder', x: 75, y: 648, w: 150, h: 62, lines: ['Backups'], color: 'store' },
  ],
  links: [
    { points: [[130, 54], [130, 190]] },
    { points: [[250, 56], [250, 148]], label: 'watches', at: [250, 108], on: 'workGround' },
    { points: [[170, 242], [170, 324]], dotted: true, later: true },
    { points: [[150, 380], [150, 426]], dotted: true, later: true },
    { points: [[225, 216], [280, 216], [280, 566], [231, 566]] },
    { points: [[150, 602], [150, 648]] },
  ],
}
export const groups = board('Groups inside groups', [
  { size: 'colors', note: 'Desktop, four levels', html: figure({ map: chart(nested, light) }) },
  { size: 'phone', note: 'Phone, the same four levels', html: figure({ map: chart(nestedPhone, light) }) },
])

/** Every outline Relay draws, with the Mermaid names that lead to it. */
const every = [
  ['square', 'Process', 'rect, process'], ['round', 'Event', 'rounded, event'], ['pill', 'Start or stop', 'stadium, terminal'],
  ['circle', 'Point', 'circle, small circle'], ['ring', 'End', 'double circle, stop'], ['diamond', 'Decision', 'diamond, question'],
  ['hexagon', 'Prepare', 'hexagon, prepare'], ['cylinder', 'Data', 'cylinder, database', 'store'], ['pipe', 'Queue', 'horizontal cylinder', 'later'],
  ['slanted', 'Input', 'lean right, manual input'], ['document', 'Document', 'document, tagged document'], ['stacked', 'Many', 'processes, documents'],
  ['framed', 'Subprocess', 'subroutine, framed box'], ['note', 'Note', 'comment, note'],
]
const tall = { circle: [64, 64], ring: [72, 72], diamond: [132, 84], cylinder: [140, 62] }
function sheet(p) {
  let out = ''
  every.forEach(([shape, name, from, color], i) => {
    const cx = 108 + (i % 5) * 218, cy = 62 + Math.floor(i / 5) * 150
    const [w, h] = tall[shape] ?? [140, 54]
    out += shape === 'note' ? noted({ x: cx - 70, y: cy - 17, w: 140, lines: [name] }, p) : part({ shape, x: cx - w / 2, y: cy - h / 2, w, h, lines: [name], color }, p)
    out += text(from, cx, cy + 62, p.muted, 400, 12, 'text-anchor="middle"')
  })
  return svg(out, 1088, 440, p, 'Every shape')
}
function ends(p) {
  let out = ''
  const kinds = [['arrow', 'arrow'], ['open', 'open arrow'], ['circle', 'circle'], ['cross', 'cross'], ['none', 'no end']]
  kinds.forEach(([kind, name], i) => {
    const x = 28 + i * 218
    out += text(name, x, 20, p.heading, 600)
    out += link({ points: [[x, 46], [x + 150, 46]], ends: ['none', kind] }, p)
    out += link({ points: [[x, 78], [x + 150, 78]], ends: [kind, kind], dotted: true }, p)
    out += link({ points: [[x, 110], [x + 150, 110]], ends: ['none', kind], heavy: true }, p)
  })
  const at = 190
  out += text('a part linked to itself', 28, at, p.heading, 600) + text('three links between the same parts', 464, at, p.heading, 600)
  out += link({ points: [[178, at + 48], [222, at + 48], [222, at + 84], [178, at + 84]], label: 'retries', at: [250, at + 70] }, p)
  out += part({ x: 28, y: at + 34, w: 150, h: 64, lines: ['Payments'] }, p)
  out += link({ points: [[614, at + 42], [790, at + 42]], label: 'asks', at: [702, at + 46] }, p)
  out += link({ points: [[790, at + 66], [614, at + 66]], label: 'answers', at: [702, at + 70], dotted: true }, p)
  out += link({ points: [[614, at + 90], [790, at + 90]], label: 'cancels', at: [702, at + 94] }, p)
  out += part({ x: 464, y: at + 26, w: 150, h: 80, lines: ['Shop'] }, p) + part({ x: 790, y: at + 26, w: 150, h: 80, lines: ['Payments'] }, p)
  return svg(out, 1088, at + 120, p, 'Every link end')
}
export const shapes = board('Every shape and link end', [
  { size: 'colors', note: 'The 14 shapes, with some of the Mermaid names that lead to each', html: figure({ map: sheet(light) }) },
  { size: 'colors', note: 'Link ends on solid, dotted and thick links', html: figure({ map: ends(light) }) },
])
