/**
 * Draws a Gantt chart for a mock: names on the left and time on the right, or stacked on a phone. Dates are
 * the ones Mermaid 13's scheduler gives for the same plan. Disposable.
 */
import { text } from '../../../dist/render/ink.js'
import { offset } from '../../../dist/render/parts.js'
import { marks } from '../../../dist/render/glyphs.js'
import { labelWidth } from '../../../dist/layout/type.mjs'
import { svg } from './sequence.mjs'

const day = 864e5
const at = (iso) => Date.parse(iso + 'T00:00Z')
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const short = (name) => (name.length < 5 ? name : name.slice(0, name === 'September' ? 4 : 3))
/** "11 to 22 January". The wide drawing has a narrow column for dates, so it shortens the month. */
export function when({ from, to = from }, brief) {
  const [a, b] = [from, to].map((iso) => new Date(at(iso)))
  const month = (d) => (brief ? short(months[d.getUTCMonth()]) : months[d.getUTCMonth()])
  if (from === to) return `${a.getUTCDate()} ${month(a)}`
  return `${a.getUTCDate()}${month(a) === month(b) ? '' : ' ' + month(a)} to ${b.getUTCDate()} ${month(b)}`
}
const list = (names) => (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0])
const changes = (t) => `Changes ${list(t.changes)}${t.in ? ` in ${t.in}` : ''}\u00a0→`

const wide = (value, size) => (labelWidth(value) * size * 0.88) / 12
function wrap(value, room, size) {
  const lines = ['']
  for (const word of value.split(' ')) {
    const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word
    if (wide(next, size) > room && lines.at(-1)) lines.push(word)
    else lines[lines.length - 1] = next
  }
  return lines
}

/** A task's mark in a box `w` wide and 18 high, with its left end at 0. */
function bar(t, w, p) {
  const heavy = t.critical ? 3 : 1.25
  const box = `width="${w}" height="18" rx="${Math.min(4, w / 2)}"`
  const line = (color) => `stroke="${color}" stroke-width="${heavy}"`
  if (t.state === 'done')
    return (
      `<rect ${box} fill="${p.tint}" ${line(p.stroke)}/>` +
      // A bar too short for its check has the check beside it.
      `<path transform="translate(${w >= 22 ? w / 2 - 6 : w + 5} 3)" d="${marks.done}" fill="none" stroke="${p.done}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
    )
  if (t.state === 'active') return offset('rect', box, 4, p.action, p.face, line(p.action), true)
  return `<rect ${box} fill="${p.face}" ${line(p.stroke)}/>`
}
const diamond = (x, y, p) => `<path d="M${x - 9} ${y}L${x} ${y - 9}L${x + 9} ${y}L${x} ${y + 9}Z" fill="${p.stroke}"/>`

const words = { done: ['done', 34], active: ['under way', 64], next: ['not started', 72], critical: ['critical', 48], milestone: ['key date', 54], off: ['days off', 52] }
function legend(names, y, size, p, left) {
  let x = left, row = y, out = ''
  for (const name of names) {
    const [label, room] = words[name]
    if (x > left && x + 40 + room > size - 2) (x = left), (row += 30)
    const mark =
      name === 'milestone' ? diamond(15, 10, p)
      : name === 'off' ? `<rect width="30" height="20" fill="${p.paper}" stroke="${p.border}"/><rect x="10" width="10" height="20" fill="${p.tint}"/>`
      : `<g transform="translate(0 1)">${bar({ state: name === 'critical' ? 'next' : name, critical: name === 'critical' }, 30, p)}</g>`
    out += `<g transform="translate(${x} ${row})">${mark}${text(label, 40, 15, p.heading)}</g>`
    x += room + 60
  }
  return { markup: out, height: row + 34 }
}

/** Dates along the top: every week, every second week, or every month, whichever has room. */
function ticks(from, to, scale) {
  const out = []
  if (scale * 7 >= 24) {
    const step = scale * 7 >= 64 ? 7 : 14
    for (let t = from; t < to; t += step * day) out.push([t, `${new Date(t).getUTCDate()} ${short(months[new Date(t).getUTCMonth()])}`])
  } else {
    const d = new Date(from)
    const every = scale * 30 >= 44 ? 1 : 2
    for (let m = d.getUTCMonth() + (d.getUTCDate() > 1 ? 1 : 0); ; m += every) {
      const t = Date.UTC(d.getUTCFullYear(), m, 1)
      if (t >= to) break
      out.push([t, short(months[m % 12])])
    }
  }
  // The year is said once, because a page can be read long after it was published.
  if (out.length) out[0][1] += ' ' + new Date(out[0][0]).getUTCFullYear()
  return out.filter(([t, label], i) => !i || (t - out[0][0]) / day * scale > wide(out[0][1], 13) + 8 || t === out[0][0])
}

/**
 * `sections` hold tasks: name, from, to, state, critical, milestone, changes, after. `closed` sections show one
 * line and one bar. `focus` names the task the reader returned to.
 */
export function gantt({ from, to, today, markers = [], sections, size, phone, focus, label, keys, repeat }, p) {
  const start = at(from), end = at(to) + day
  const column = phone ? 0 : 384, inset = phone ? 12 : 14
  const left = phone ? inset : column, right = size - (phone ? 6 : 9) - inset - 2
  const scale = (right - left) / ((end - start) / day)
  const x = (time) => left + ((time - start) / day) * scale
  const by = phone ? 6 : 9
  let y = 0, back = '', over = '', front = ''
  const lines = []

  // Today and an author's marked days are named below the dates, so their lines cross no date.
  const flags = [...markers.map((m) => ({ ...m, ink: p.heading, line: p.stroke })), ...(today ? [{ day: today, name: 'Today', ink: p.action, line: p.action }] : [])]
  const dates = (row) => ticks(start, end, scale).map(([t, name]) => text(name, x(t), row, p.muted)).join('')
  y += 18
  front += dates(y - 4)
  if (flags.length) y += 20
  const flagRow = y - 3
  y += phone ? 8 : 6
  const top = flagRow + 5

  const track = (row, tall) => {
    let out = `<rect x="${left}" y="${row}" width="${right - left}" height="${tall}" rx="3" fill="${p.paper}"/>`
    // Under 4 px a day, days off would be a fine stripe, so they are left out.
    if (scale >= 4)
      for (let t = start; t < end; t += day) if (new Date(t).getUTCDay() === 6) out += `<rect x="${x(t)}" y="${row}" width="${scale * 2}" height="${tall}" fill="${p.tint}"/>`
    return out
  }
  const mark = (t, middle) => {
    if (t.milestone) {
      const cx = x(at(t.from)) + scale / 2
      return diamond(cx, middle, p) + (t.state === 'done' ? `<path transform="translate(${cx + 14} ${middle - 6})" d="${marks.done}" fill="none" stroke="${p.done}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : '')
    }
    // One day of a long plan is still wide enough to see.
    const w = Math.max(8, x(at(t.to ?? t.from) + day) - x(at(t.from)) - 2)
    return `<g transform="translate(${x(at(t.from)) + 1} ${middle - 9})">${bar(t, w, p)}</g>`
  }

  for (const section of sections) {
    const from = y
    y += phone ? 38 : 34
    let inside = ''
    if (section.closed) {
      const all = section.tasks, state = all.every((t) => t.state === 'done') ? 'done' : 'next'
      const span = { from: all[0].from, to: all.map((t) => t.to ?? t.from).sort().at(-1), state }
      front += text(`${all.length} tasks${state === 'done' ? ', all done' : ''}, ${when(span)}`, inset + 2, y + 9, p.muted)
      inside += track(y + 20, 28)
      over += mark(span, y + 34)
      y += 60
    }
    for (const t of section.closed ? [] : section.tasks) {
      const top = y
      if (phone) {
        const room = right - inset - 4
        const names = wrap(t.name, room, 15)
        front += names.map((l, i) => text(l, inset + 2, y + 14 + i * 20, p.ink, 650, 15)).join('')
        y += names.length * 20
        const state = { done: ' · done', active: ' · under way' }[t.state] ?? (t.after ? `, after ${t.after}` : '')
        for (const l of wrap(when(t) + state, room, 13)) (front += text(l, inset + 2, y + 13, p.muted)), (y += 18)
        if (t.changes) for (const l of wrap(changes(t), room, 13)) (front += text(l, inset + 2, y + 13, p.action, 650)), (y += 18)
        inside += track(y + 6, 28)
        over += mark(t, y + 20)
        y += 34
      } else {
        const names = wrap(t.name, 246, 15)
        const tall = Math.max(30, names.length * 20 + (t.changes ? 20 : 0) + 6)
        front += names.map((l, i) => text(l, inset + 2, y + 20 + i * 20, p.ink, 650, 15)).join('')
        front += text(when(t, true), column - 14, y + 20, p.muted, 400, 13, 'text-anchor="end"')
        if (t.changes) front += text(changes(t), inset + 2, y + 19 + names.length * 20, p.action, 650)
        inside += track(y, tall)
        over += mark(t, y + tall / 2)
        y += tall
      }
      if (focus === t.name) front += `<rect x="${inset - 5}" y="${top - 4}" width="${right - inset + 9}" height="${y - top + 8}" rx="4" fill="none" stroke="${p.action}" stroke-width="2"/>`
      y += phone ? 18 : 8
    }
    y += phone ? (section.closed ? 0 : -4) : 6
    const box = `x="1" y="${from}" width="${size - by - 2}" height="${y - from}" rx="7"`
    back += offset('rect', box, by, p.workGround, 'none', `stroke="${p.border}"`) + inside
    front += text(section.name, inset + 2, from + 21, p.heading, 650, 14)
    if (section.closed !== undefined)
      front += `<path d="${section.closed ? 'M-5 -3L0 3L5 -3' : 'M-5 3L0 -3L5 3'}" transform="translate(${right - 8} ${from + 17})" fill="none" stroke="${p.ink}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>`
    lines.push(y - (section.closed ? 12 : 14))
    y += by + (phone ? 10 : 12)
  }
  if (repeat) (front += dates(y + 8)), (y += 14)

  // The line passes behind the bars and only over the time side, so it never crosses a name on a wide drawing.
  let through = ''
  for (const flag of flags) {
    const fx = x(at(flag.day)) + scale / 2, w = wide(flag.name, 13)
    const tx = Math.max(left + w / 2, Math.min(right - w / 2, fx))
    front += text(flag.name, tx, flagRow, flag.ink, 650, 13, 'text-anchor="middle"')
    const parts = phone ? tracks(back) : [[top, lines.at(-1)]]
    for (const [a, b] of parts) through += `<path d="M${fx} ${a}V${b}" stroke="${flag.line}" stroke-width="1.5" ${flag.name === 'Today' ? '' : 'stroke-dasharray="5 4"'}/>`
  }
  const key = legend(keys, y + 14, size, p, phone ? 2 : 14)
  return svg(back + through + over + front + key.markup, size, key.height, p, label)
}
/** On a phone the line shows only in each task's own strip, because text sits between them. */
const tracks = (markup) => [...markup.matchAll(/<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="28" rx="3"/g)].map(([, y]) => [+y, +y + 28])
