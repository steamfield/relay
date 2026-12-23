/** Parts with rows, links that say something at each end, and a key in the drawing's own marks. For tables and classes. Disposable. */
import { text } from '../../../dist/render/ink.js'
import { glyphs } from '../../../dist/render/glyphs.js'
import { labelWidth } from '../../../dist/layout/type.mjs'
import { link } from './flowchart.mjs'

export const wideOf = (value) => Math.ceil((labelWidth(value) * 13) / 12)
/** What a field is for: it tells records apart, it points at another table, or no two are the same. */
export const keys = {
  PK: 'M1.5 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M7.5 8H15 M11.5 8V11 M14.5 8V11',
  FK: 'M0.5 8H8 M5.5 5L8.5 8L5.5 11 M10.5 4H15.5V12H10.5Z',
  UK: 'M2 8a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M6.6 6.4L8.4 5V11',
}
export const keyMark = (name, x, y, p) => `<path transform="translate(${x} ${y}) scale(.875)" d="${keys[name]}" fill="none" stroke="${p.stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`

const pitch = 22
/** Where every line of a part sits. Space and one pale plate separate its sections, never a rule. */
function measure({ subtitle, fields = [], methods = [] }) {
  const first = 27 + (subtitle ? 18 : 0) + 26
  const last = first + (fields.length - 1) * pitch
  if (!methods.length) return { first, h: last + 13 }
  const plate = last + (fields.length ? 12 : 6)
  const room = methods.length * pitch + 9
  return { first, plate, room, h: plate + room + 6 }
}
export const heightOf = (n) => measure(n).h

/** A field or method is [mark, name, type, style]. A field's mark can be several keys. */
export function table(n, p) {
  const { x, y, w, name, subtitle, fields = [], methods = [] } = n
  const { first, plate, room, h } = measure(n)
  const column = Math.max(1, ...fields.map(([mark]) => (Array.isArray(mark) ? mark.length : 1)))
  const indent = Array.isArray((fields[0] ?? methods[0])[0]) ? 14 + column * 18 + 3 : 29
  const row = ([mark, label, type, style], at) => {
    const own = { abstract: 'font-style="italic"', static: 'text-decoration="underline"' }[style] ?? ''
    return (
      (Array.isArray(mark) ? mark.map((key, i) => keyMark(key, 14 + i * 18, at - 11.5, p)).join('') : text(mark, 14, at, p.muted, 600)) +
      text(label, indent, at, p.ink, mark.includes?.('PK') ? 650 : 400, 13, own) +
      (type ? text(type, w - 14, at, p.muted, 400, 13, 'text-anchor="end"') : '')
    )
  }
  return (
    `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="4" fill="${p.face}" stroke="${p.stroke}" stroke-width="1.25"/>` +
    text(name, 14, 27, p.ink, 650, 15) + (subtitle ? text(subtitle, 14, 45, p.muted) : '') +
    fields.map((f, i) => row(f, first + i * pitch)).join('') +
    (methods.length ? `<rect x="6" y="${plate}" width="${w - 12}" height="${room}" rx="2" fill="${p.tint}"/>` + methods.map((m, i) => row(m, plate + 20 + i * pitch)).join('') : '') +
    '</g>'
  )
}

/** Marks at a link's end, drawn with the part's edge at 0 and the link arriving from the left. `room` is where the line stops. */
const crow = 'M-13 0L0 -7M-13 0L0 7M-13 0H0'
const ends = {
  one: ['M-8 -6V6M-13 -6V6M-20 0H0'],
  'one or none': ['M-8 -6V6M-13 0H0', 0, 18],
  'any number': [crow, 0, 18],
  'at least one': [crow + 'M-17 -6V6M-20 0H-13'],
  kind: ['M0 0L-13 -7.5V7.5Z', 13, 0, 'paper'],
  whole: ['M0 0L-10 -6L-20 0L-10 6Z', 20, 0, 'stroke'],
  holds: ['M0 0L-10 -6L-20 0L-10 6Z', 20, 0, 'paper'],
  open: ['M-8 -5L0 0L-8 5', 1],
}
export function mark(kind, x, y, angle, p) {
  const [d, , ring, fill] = ends[kind]
  return (
    `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${p.stroke}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${d}" fill="${fill ? p[fill] : 'none'}"/>${ring ? `<circle cx="-${ring}" r="4.5" fill="${p.paper}"/>` : ''}</g>`
  )
}

/** `from` and `to` are { mark, word, below }. A word sits beside its own end, on the side the link doesn't turn to. */
export function relation({ points, from = {}, to = {}, dashed, label, at }, p) {
  const go = points.map((q) => [...q])
  const tips = [[from, 0, 1], [to, points.length - 1, points.length - 2]].map(([end, i, next]) => {
    const [x, y] = points[i], out = [Math.sign(points[next][0] - x), Math.sign(points[next][1] - y)]
    const stop = end.mark ? ends[end.mark][1] ?? 0 : 0
    go[i] = [x + out[0] * stop, y + out[1] * stop]
    const drawn = end.mark ? mark(end.mark, x, y, (Math.atan2(-out[1], -out[0]) * 180) / Math.PI, p) : ''
    if (!end.word) return drawn
    const place = out[0] ? [x + out[0] * 6, y + (end.below ? 21 : -12)] : [x + 14, y + (out[1] > 0 ? 17 : -8)]
    return drawn + text(end.word, ...place, p.heading, 400, 12, `text-anchor="${out[0] < 0 ? 'end' : 'start'}"`)
  })
  const [a, b] = points
  const middle = at ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 4]
  return link({ points: go, ends: ['none', 'none'], dotted: dashed, label, at: middle }, p) + tips.join('')
}

/** Entries are [drawing in a 30 by 20 box, words]. They wrap to the width. */
export function key(entries, y, size, p, left = 14) {
  let x = left, row = y, out = ''
  for (const [drawn, words, room = 30] of entries) {
    const across = room + 10 + wideOf(words)
    if (x > left && x + across > size - 2) (x = left), (row += 30)
    out += `<g transform="translate(${x} ${row})">${drawn}${text(words, room + 10, 15, p.heading)}</g>`
    x += across + 20
  }
  return { markup: out, height: row + 34 }
}
export const line = (p, dashed, end) => `<path d="M0 10H${end ? 29 : 30}" fill="none" stroke="${p.stroke}" stroke-width="1.5" ${dashed ? 'stroke-dasharray="4 5" stroke-linecap="round"' : ''}/>${end ? mark(end, 30, 10, 0, p) : ''}`

/** Parts in one column, top to bottom, with `gap` between them, less where no link runs. */
export function stack(parts, x, w, top, gap) {
  let y = top
  return Object.fromEntries(parts.map((n) => {
    const placed = { ...n, x, y, w, h: heightOf(n) }
    y += placed.h + (gap.call ? gap(n) : gap)
    return [n.id, placed]
  }))
}
export const inPlace = (parts, spots, w) => Object.fromEntries(parts.map((n) => [n.id, { ...n, x: spots[n.id][0], y: spots[n.id][1], w, h: heightOf(n) }]))
