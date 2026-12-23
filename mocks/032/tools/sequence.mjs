/**
 * Draws a sequence diagram for a mock. The parts, colors, icons and type come from Relay's own renderer, so
 * the mock can't drift from the product. Only the rows, lines and blocks are drawn here. Disposable.
 */
import { escape, text, waiting } from '../../../dist/render/ink.js'
import { job, offset, plate } from '../../../dist/render/parts.js'
import { glyphs, marks } from '../../../dist/render/glyphs.js'
import { labelWidth } from '../../../dist/layout/type.mjs'

// The one mark Relay doesn't have yet: Mermaid's `actor`.
glyphs.person = 'M8 1.5a3 3 0 1 1 0 6a3 3 0 1 1 0 -6 M2 15v-1.5a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4V15Z'

/** What a block's label says before the author's words, which are shown unchanged. Empty text still reads. */
const words = { opt: 'Optional', loop: 'Repeats', break: 'May stop here', critical: 'Must happen' }
function named(block, i, count, said) {
  if (block === 'alt' && said) return i ? 'Or ' : 'Either '
  if (block === 'alt') return i && i === count - 1 ? 'Otherwise' : `Choice ${i + 1}`
  const word = block === 'par' ? `Together, ${i + 1} of ${count}` : block === 'critical' && i ? 'If this happens' : words[block]
  return said ? word + ' · ' : word
}
const width = (value) => Math.ceil((labelWidth(value) * 13) / 12)
const capital = (value) => value[0].toUpperCase() + value.slice(1)
/** Quiet enough to step back, dark enough to read. */
const faded = (p) => (p.paper === '#ffffff' ? { line: '#b3bdb8', text: '#6a7772' } : { line: '#4c5c55', text: '#8fa39a' })
const halo = (color) => `paint-order="stroke" stroke="${color}" stroke-width="5" stroke-linejoin="round"`

/** Words of different weight on one line, spaced by the browser. */
function phrase(runs, x, y, options = '') {
  const spans = runs.map(([value, fill, weight]) => `<tspan fill="${fill}" font-weight="${weight}">${escape(value)}</tspan>`)
  return `<text x="${x}" y="${y}" font-size="13" ${options}>${spans.join('')}</text>`
}

/** Arrow ends: filled for a message, open for one nobody waits for, a cross where the author drew one. */
function tip(end, x, y, way, color) {
  const place = `transform="translate(${x} ${y}) rotate(${way > 0 ? 0 : 180})"`
  if (end === 'open') return `<path ${place} d="M-8 -5L0 0L-8 5" fill="none" stroke="${color}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>`
  if (end === 'cross') return `<path ${place} d="M-13 -5L-3 5M-13 5L-3 -5" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`
  return `<path fill="${color}" ${place} d="M0 0L-9 -5V5Z"/>`
}

/** `who` names the participant when its label can't sit centered on its own line. */
const stateName = (item) => (item.who ? `${item.who} ${item.state}` : capital(item.state))
/** Room for a state's icon and words. */
const stateWidth = (item) => 36 + Math.round(width(stateName(item)) * 0.9 + (item.why ? width(' · ' + item.why) * 0.78 : 0))

/** What a participant is doing, written on its line where it changes. */
function change(item, y, x, size, p) {
  const name = stateName(item)
  const w = stateWidth(item)
  const amber = item.state === 'waiting' && item.when !== 'ended' && item.when !== 'next'
  const left = Math.max(2, Math.min(size - w - 2, x[item.id] - w / 2))
  const quiet = item.when === 'next' && faded(p)
  const ink = amber ? waiting.ink : quiet ? quiet.text : item.state === 'waiting' ? p.attention : p[item.state]
  const line = amber ? waiting.ink : quiet ? quiet.line : p.stroke
  return (
    `<rect x="${left}" y="${y}" width="${w}" height="26" rx="4" fill="${amber ? waiting.face : p.face}" stroke="${line}" stroke-width="1.25"/>` +
    `<path transform="translate(${left + 9} ${y + 7})" d="${marks[item.state]}" fill="${item.state === 'waiting' ? ink : 'none'}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>` +
    phrase([[name, ink, 650], ...(item.why ? [[' · ' + item.why, amber ? ink : p.ink, 400]] : [])], left + 26, y + 17.5)
  )
}

function note(lines, left, y, w, p) {
  const h = 16 + lines.length * 18
  return (
    `<path d="M${left} ${y}H${left + w - 12}L${left + w} ${y + 12}V${y + h}H${left}Z" fill="${p.tint}" stroke="${p.border}" stroke-linejoin="round"/>` +
    `<path d="M${left + w - 12} ${y}V${y + 12}H${left + w}" fill="none" stroke="${p.border}" stroke-linejoin="round"/>` +
    lines.map((line, i) => text(line, left + 12, y + 21 + i * 18, p.ink)).join('')
  )
}

/** A participant at the top of its line, in Relay's part drawing. */
function head(n, x, y, p) {
  const part = { kind: 'service', shape: 'square', rows: [], ...n, status: !!n.state }
  const box = { id: n.id, x: x - n.w / 2, y, w: n.w, h: n.h, lines: [n.label], subtitle: [], rows: [], titleY: n.shape === 'cylinder' ? 34 : 29, detailY: 70, details: [] }
  return plate(part, box, { [n.id]: { state: n.state ?? 'idle' } }, p, false, false)
}

/** The same participant at phone size: name at 13 px, up to two lines, with its color and icon. */
function small(n, x, y, w, size, p, nameHeight) {
  const wait = n.state === 'waiting', ink = wait ? waiting : p
  const beside = n.kind && Math.max(...n.short.map(width)) * 0.95 + 34 <= w
  const h = nameHeight, left = Math.max(1, Math.min(size - w - 7, x - w / 2))
  const line = `stroke="${wait ? waiting.ink : n.outside ? p.muted : p.stroke}" stroke-width="1.25" ${n.outside ? 'stroke-dasharray="5 4"' : ''}`
  const drum = n.shape === 'cylinder'
  const [tag, box] = drum ? ['path', `d="M0 6C0 -2 ${w} -2 ${w} 6V${h - 6}c0 8 -${w} 8 -${w} 0Z"`] : ['rect', `width="${w}" height="${h}" rx="4"`]
  const color = !wait && job({ kind: 'service', ...n })
  const fill = n.outside && !wait ? p.outside : ink.face
  let out = color ? offset(tag, box, 5, p[color], fill, line, true) : `<${tag} ${box} fill="${fill}" ${line}/>`
  if (drum) out += `<path d="M0 6c0 8 ${w} 8 ${w} 0" fill="none" ${line}/>`
  if (n.kind) out += `<path transform="translate(8 ${beside && n.short.length === 1 ? h / 2 - 7 : 7}) scale(.85)" d="${glyphs[n.kind]}" fill="none" stroke="${ink.ink}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`
  // An icon sits above a name that is too long to share its line.
  const at = beside ? 27 : 9, first = n.kind && !beside ? 36 : n.short.length > 1 ? h / 2 - 3 : h / 2 + (drum ? 9 : 5)
  out += n.short.map((value, i) => text(value, at, first + i * 16, n.outside && !wait ? p.muted : ink.ink, 650)).join('')
  return `<g transform="translate(${left} ${y})">${out}</g>`
}

/**
 * `people` are placed in order and `rows` run downwards. `heads` is 'parts' on a wide drawing, 'names' for the
 * phone's small participants, and 'none' when a pinned row above the drawing holds them. `still` has no moment.
 */
export function sequence({ people, rows, size, x, heads = 'parts', nameWidth = 104, nameHeight = 46, stagger, box, pitch = 50, inset = 14, repeat, still, ink: p }) {
  const quiet = faded(p), wide = heads === 'parts'
  let under = '', bars = '', wires = '', over = '', late = ''
  const said = [], active = {}, ends = {}, start = {}
  const top = box ? 40 : 14, base = box ? 36 : 2
  const drop = (i) => (stagger && i % 2 ? nameHeight + 12 : 0)
  people.forEach((n, i) => {
    if (n.created) return
    start[n.id] = heads === 'none' ? 0 : wide ? top + n.h : base + drop(i) + nameHeight
  })
  let y = heads === 'none' ? 6 : Math.max(...Object.values(start)) + (box ? 28 : wide ? 8 : 12)

  function message(item, depth, ground) {
    const a0 = x[item.from], self = item.from === item.to, b0 = self ? a0 : x[item.to]
    const way = self ? 1 : Math.sign(b0 - a0)
    const edge = (id) => (active[id] === undefined ? 0 : 4)
    const [line, ink, weight] = {
      past: [item.end === 'open' ? p.laterLine : p.stroke, p.heading, 1.5],
      now: [p.action, p.action, 2.5],
      next: [p.line, p.muted, 1.5],
      skipped: [quiet.line, quiet.text, 1.25],
    }[item.when ?? 'past']
    const dash = item.reply ? 'stroke-dasharray="4 5" stroke-linecap="round"' : ''
    const runs = [...(item.n ? [[item.n + '  ', item.when === 'skipped' ? ink : p.muted, 400]] : []), [item.text, ink, item.when === 'now' ? 700 : 600]]
    const a = a0 + way * edge(item.from)
    if (self) {
      const out = a + 30
      wires += `<path d="M${a} ${y - 8}H${out - 6}q6 0 6 6V${y + 8}q0 6 -6 6H${a + 7}" fill="none" stroke="${line}" stroke-width="${weight}" ${dash}/>` + tip(item.end, a, y + 14, -1, line)
      said.push(phrase(runs, out + 8, y + 7, halo(ground)))
      y += 14
      return
    }
    const made = people.find((n) => n.id === item.creates)
    const b = b0 - way * (made ? (wide ? made.w : 0) / 2 : edge(item.to))
    const half = width(runs.map(([value]) => value).join('')) / 2
    // Scrolled sideways, the far end can be out of sight, so the text stays by the left end
    // and the other end is named below the arrow.
    const far = item.far && !wide
    const middle = far ? 0 : Math.max(half + 8 + depth * 6, Math.min(size - half - 8 - depth * 6, (a + b) / 2))
    said.push(phrase(runs, far ? Math.min(a, b) + 10 : middle, y - 10, `${far ? '' : 'text-anchor="middle"'} ${halo(ground)}`))
    wires += `<path d="M${a} ${y}H${b - way * (item.end === 'open' ? 1 : item.end === 'cross' ? 0 : 7)}" fill="none" stroke="${line}" stroke-width="${weight}" ${dash}/>` + tip(item.end, b, y, way, line)
    if (far) said.push(phrase([[`${way > 0 ? 'to' : 'from'} ${item.far}`, p.muted, 400]], Math.min(a, b) + 10, y + 18, halo(ground)))
    if (item.when !== 'skipped') wires += `<circle cx="${a}" cy="${y}" r="2.75" fill="${line}"/>`
    if (item.at !== undefined) {
      const cx = a + (b - a) * item.at
      wires += `<circle cx="${cx}" cy="${y}" r="10" fill="${line}" opacity=".16"/><circle cx="${cx}" cy="${y}" r="5.2" fill="${line}"/>`
    }
    if (far) y += 14
    if (made) {
      // A phone has no room beside the arrow, so the new part hangs below it.
      late += wide ? head(made, b0, y - made.h / 2, p) : small(made, b0, y + 9, nameWidth, size, p, nameHeight)
      start[made.id] = wide ? y + made.h / 2 : y
      y += wide ? made.h / 2 - 6 : 48
    }
  }

  /** How far left and right some rows reach, so a block is only as wide as the conversation in it. */
  function reach(items) {
    const at = items.flatMap((item) => {
      if (item.block) return item.branches.flatMap((b) => reach(b.rows)).map((v, i) => v + (i % 2 ? 12 : -12))
      if (item.state) return [x[item.id] - stateWidth(item) / 2 - 12, x[item.id] + stateWidth(item) / 2 + 12]
      if (item.from) return [x[item.from] - 74, x[item.from] + 74, x[item.to] - 74, x[item.to] + 74]
      return []
    })
    return [Math.min(...at), Math.max(...at)]
  }

  function walk(items, depth, ground) {
    items.forEach((item, index) => {
      let left = inset + depth * (wide ? 12 : 6), across = size - left * 2 - (wide ? 0 : 6)
      if (item.block && wide) {
        const [from, to] = reach([item])
        const label = Math.max(...item.branches.map((b, i) => width(named(item.block, i, item.branches.length, b.text) + (b.text ?? '') + (b.skipped ? ' · not this time' : '')))) + 28
        const start = Math.max(left, from + 12)
        across = Math.min(left + across, Math.max(to - 12, start + label)) - start
        left = start
      }
      if (item.block) {
        item.branches.forEach((branch, i) => {
          y += i || heads === 'none' ? 14 : 22
          const from = y
          // Grounds don't stack: a block inside a block goes back to paper.
          const colored = !branch.skipped && !depth
          const inner = colored ? p.workGround : branch.skipped ? p.paper : ground
          const slot = under.length
          y += 28
          walk(branch.rows, depth + 1, inner)
          y += 20
          const shape = `x="${left}" y="${from}" width="${across}" height="${y - from}" rx="7"`
          const drawn = colored
            ? offset('rect', shape, wide ? 9 : 6, p.workGround, 'none', `stroke="${p.border}"`)
            : `<rect fill="none" stroke="${branch.skipped ? quiet.line : p.border}" ${shape}/>`
          under = under.slice(0, slot) + drawn + under.slice(slot)
          const at = left + 14, ink = branch.skipped ? quiet.text : p.heading
          const runs = [[named(item.block, i, item.branches.length, branch.text), branch.skipped ? ink : p.muted, 400], [branch.text ?? '', ink, 650]]
          if (branch.skipped) runs.push([' · not this time', ink, 400])
          // The label covers the lines it crosses, the way link labels do.
          const cover = width(runs.map(([value]) => value).join('')) * 0.92 + 6
          said.push(`<rect x="${at - 4}" y="${from + 10}" width="${cover}" height="16" fill="${inner}"/>`, phrase(runs, at, from + 21))
          y += 6
        })
      } else if (item.rect) {
        const from = y + 12, slot = under.length
        y += 14
        walk(item.rows, depth, item.rect)
        y += 14
        under = under.slice(0, slot) + `<rect x="${left}" y="${from}" width="${across}" height="${y - from}" rx="4" fill="${item.rect}"/>` + under.slice(slot)
      } else if (item.state) {
        // Two states in a row each get their own row, so neighbors never overlap.
        over += change(item, y + 12, x, size, p)
        y += items[index + 1]?.state ? 32 : 40
      } else if (item.note) {
        const lines = wide ? [item.note] : item.short
        const w = Math.max(...lines.map(width)) + 28, middle = (x[item.over[0]] + x[item.over.at(-1)]) / 2
        over += note(lines, Math.max(1, middle - w / 2), y + 14, w, p)
        y += 22 + lines.length * 18
      } else if (item.stop) {
        bars += `<rect x="${x[item.stop] - 4}" y="${active[item.stop]}" width="8" height="${y + 8 - active[item.stop]}" fill="${p.face}" stroke="${p.stroke}" stroke-width="1.25"/>`
        delete active[item.stop]
        y += 8
      } else if (item.ends) {
        y += 24
        ends[item.ends] = y
        over += `<path d="M${x[item.ends] - 6} ${y - 6}l12 12m0 -12l-12 12" stroke="${p.stroke}" stroke-width="2" stroke-linecap="round"/>` + phrase([[people.find((n) => n.id === item.ends).label + ' ends', p.muted, 400]], x[item.ends] + 14, y + 4, halo(item.on ?? p.paper))
      } else {
        y += pitch - (depth && !index ? 6 : 0)
        if (item.starts) active[item.starts] = y
        message(item, depth, ground)
      }
    })
  }
  walk(rows, 0, p.paper)
  y += 26
  const lines = people.map((n) => `<path d="M${x[n.id]} ${start[n.id]}V${ends[n.id] ?? y}" stroke="${p.border}" stroke-width="1.25"/>`).join('')
  const shown = people.map((n) => (still ? { ...n, state: undefined } : n))
  const row = (at) => shown.map((n, i) => (n.created ? '' : wide ? head(n, x[n.id], at, p) : small(n, x[n.id], at - top + base + drop(i), nameWidth, size, p, nameHeight))).join('')
  let crown = ''
  if (heads !== 'none') {
    if (box) {
      const inside = people.filter((n) => box.ids.includes(n.id)), room = wide ? inside[0].w : nameWidth
      const from = x[inside[0].id] - room / 2 - 8, to = x[inside.at(-1).id] + room / 2 + 14
      const frame = (at, h) => offset('rect', `x="${from}" y="${at}" width="${to - from}" height="${h}" rx="7"`, 9, p.workGround, p.paper, `stroke="${p.border}"`)
      const label = (at) => `<rect x="${from + 10}" y="${at - 8}" width="${width(box.label) * 0.85 + 6}" height="16" fill="${p.paper}"/>` + text(box.label, from + 14, at + 5, p.heading, 600)
      crown += frame(12, (wide ? inside[0].h : 46) + 44) + label(12)
      // The lines leave from the parts, so they cross the frame's lower edge.
      crown += inside.map((n) => `<path d="M${x[n.id]} ${start[n.id]}V${start[n.id] + 26}" stroke="${p.border}" stroke-width="1.25"/>`).join('')
    }
    crown += row(top)
    if (repeat) {
      crown += row(y)
      y += Math.max(...people.map((n) => n.h)) + 8
    }
  }
  return { markup: under + lines + bars + wires + said.join('') + late + over + crown, height: y }
}

/** The key below the drawing, in the drawing's own marks. It wraps to the width. */
const entries = { message: ['message', 56], reply: ['reply', 34], later: ['without waiting', 96], busy: ['busy', 32], store: ['keeps data', 70], work: ['background work', 106], external: ['someone else’s', 96] }
export function key(names, y, p, size, left = 14) {
  let x = left, row = y, out = ''
  for (const name of names) {
    const [label, room] = entries[name]
    if (x > left && x + 40 + room > size - 4) (x = left), (row += 28)
    const face = `fill="${p.face}" stroke="${p.stroke}" stroke-width="1.25"`
    let mark
    if (name === 'store') mark = offset('path', 'd="M0 4C0 -1 30 -1 30 4V17c0 5 -30 5 -30 0Z"', 4, p.store, p.face, `stroke="${p.stroke}" stroke-width="1.25"`, true) + `<path d="M0 4c0 5 30 5 30 0" fill="none" stroke="${p.stroke}" stroke-width="1.25"/>`
    else if (name === 'work') mark = offset('rect', 'width="30" height="20" rx="3"', 4, p.later, p.face, `stroke="${p.stroke}" stroke-width="1.25"`, true)
    else if (name === 'external') mark = `<rect width="30" height="20" rx="3" ${face}/><path fill="none" stroke="${p.hatch}" d="M2 9L9 2M2 16L16 2M6 18L22 2M13 18L28 3M20 18L28 10"/>`
    else if (name === 'busy') mark = `<path d="M15 -3V23" stroke="${p.border}" stroke-width="1.25"/><rect x="11" y="2" width="8" height="16" ${face}/>`
    else {
      const color = name === 'later' ? p.laterLine : p.stroke
      const end = { later: 'open' }[name]
      mark = `<path d="M0 10H${end ? 29 : 23}" fill="none" stroke="${color}" stroke-width="1.5" ${name === 'reply' ? 'stroke-dasharray="4 5" stroke-linecap="round"' : ''}/>` + tip(end, 30, 10, 1, color)
    }
    out += `<g transform="translate(${x} ${row})">${mark}${text(label, 40, 15, p.heading)}</g>`
    x += room + 60
  }
  return { markup: out, height: row - y + 34 }
}

export function svg(markup, w, h, p, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escape(label)}" font-family="system-ui, sans-serif" font-kerning="none" xml:space="preserve"><rect width="${w}" height="${h}" fill="${p.paper}"/>${markup}</svg>`
}

/** A whole drawing with its key. */
export function drawing({ legend = ['message', 'reply'], label, ...options }) {
  const made = sequence(options)
  const below = key(legend, made.height + 14, options.ink, options.size, options.heads === 'parts' || !options.heads ? 14 : 2)
  return svg(made.markup + below.markup, options.size, made.height + 14 + below.height, options.ink, label)
}
