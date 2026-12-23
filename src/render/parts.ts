/** Draws a part and the story information inside it. */
import { insideText } from '../contract.js'
import type { Box, Content, Facts, Group, Inside, Part, State, View } from '../contract.js'
import { partsWithin } from '../groups.js'
import { circular, fold, innerWidth, sheet } from '../outline.js'
import { paths, second } from './outlines.js'
import { glyphs, marks } from './glyphs.js'
import { escape, text } from './ink.js'
import { fill, own, stroke, type Color, type Plates, type Surface } from './plates.js'

function icon(path: string, x: number, y: number, color: Color, solid = false) {
  return `<path transform="translate(${x} ${y})" d="${path}" ${solid ? fill(color) : 'fill="none"'} ${stroke(color)} stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
}

function status(state: State, x: number, y: number, p: Surface) {
  const color = {
    idle: p.muted,
    waiting: p.waiting,
    running: p.action,
    failed: p.failed,
    done: p.done,
  }[state]
  return (
    icon(marks[state], x, y - 11, color, state === 'waiting' || state === 'running') +
    text(state[0].toUpperCase() + state.slice(1), x + 17, y, color, 650)
  )
}

export type Job = 'store' | 'gateway' | 'later'

/** The color a part earns from its shape or authored kind. Names are never used to guess. */
export function job(n: Part): Job | undefined {
  if (n.shape === 'note') return undefined
  if (n.kind === 'gateway') return 'gateway'
  if (n.shape === 'pipe' || n.kind === 'queue' || n.kind === 'worker') return 'later'
  return n.shape === 'cylinder' ? 'store' : undefined
}

/** A group takes the pale version of the color most of its members carry. */
export function ground(group: Group, { nodes, groups }: View) {
  const members = partsWithin(groups, group.id)
  const jobs = nodes.filter((n) => members.includes(n.id) && n.shape !== 'note').map(job)
  const most = (kind: Job) => jobs.filter((j) => j === kind).length * 2 > jobs.length
  return most('later') ? 'laterGround' : most('store') ? 'storeGround' : 'workGround'
}

/** Print a flat color out of register with its outline. An edge leaves the face clear for state. */
export function offset(
  tag: string,
  geometry: string,
  by: number,
  color: Color,
  face: Color | undefined,
  line: string,
  edge = false,
) {
  const back = `<${tag} class="face" ${face ? fill(face) : 'fill="none"'} ${geometry}/>`
  const slab = `<${tag} class="slab" transform="translate(${by} ${by})" ${fill(color)} ${geometry}/>`
  return `<g class="shell">${edge ? slab + back : back + slab}<${tag} fill="none" ${line} ${geometry}/></g>`
}

/** The two sheets behind a stack, the furthest first. */
function sheetsBehind(w: number, h: number, look: string) {
  return [2, 1]
    .map((n) => `<rect transform="translate(${n * sheet} ${-n * sheet})" width="${w}" height="${h}" ${look}/>`)
    .join('')
}

/** A pale sheet with its corner folded down. */
function noteOutline(n: Part, { w, h }: Box, p: Plates['ordinary'], edge: boolean, slab?: Color) {
  const dash = n.outside ? 'stroke-dasharray="5 4"' : ''
  const line = `${stroke(own(n.paint?.line, p.border))} stroke-linejoin="round" ${dash}`
  const shape = `d="M0 0H${w - fold}L${w} ${fold}V${h}H0Z"`
  const face = slab
    ? offset('path', shape, 6, slab, p.tint, line, edge)
    : `<path class="face" ${fill(p.tint)} ${line} ${shape}/>`
  return face + `<path fill="none" ${line} d="M${w - fold} 0V${fold}H${w}"/>`
}

/** The diagonal lines across someone else's part. */
export function hatching(w: number, h: number, color: Color) {
  let d = ''
  for (let i = 0; i < w + h; i += 7) {
    const start = Math.max(2, i - h + 2),
      end = Math.min(i - 2, w - 2)
    if (end > start) d += `M${start} ${i - start}L${end} ${i - end}`
  }
  return `<path fill="none" ${stroke(color)} stroke-width=".8" d="${d}"/>`
}

/** A story, or a plate, shows only the slipped edge of its color. */
export function outline(n: Part, box: Box, p: Surface, held: boolean, plain: boolean, edge: boolean, slab?: Color) {
  const back = n.shape === 'stacked' ? 2 * sheet : 0
  const w = box.w - back
  const h = box.h - back
  const color = held ? p.ink : n.outside && !n.paint?.line ? p.muted : p.stroke
  const line = `${stroke(color)} stroke-width="${held ? 2.3 : n.inside ? 2 : 1.25}"`
  // Without a story, a fill separates decisions from the parts that do the work.
  const face = n.outside && !slab ? p.outside : plain && n.shape === 'diamond' ? p.tint : p.face
  const border = `${line} ${n.outside ? 'stroke-dasharray="5 4"' : ''}`
  const shape = (tag: string, geometry: string) =>
    slab
      ? offset(tag, geometry, 6, slab, face, border, edge)
      : `<${tag} class="face" ${fill(face)} ${border} ${geometry}/>`
  const path = paths(n.shape, w, h)
  if (path) {
    const inner = path.inner ? `<path fill="none" ${line} d="${path.inner}"/>` : ''
    return shape('path', `d="${path.face}"`) + inner
  }
  const capsule = circular(n.shape) || n.shape === 'pill'
  const rounding = `rx="${capsule ? h / 2 : n.shape === 'round' ? 14 : 4}"`
  let body = shape('rect', `width="${w}" height="${h}" ${rounding}`) + second(n.shape, w, h, line)
  if (n.kind === 'external') body += hatching(w, h, p.hatch)
  if (!back) return body
  const sheets = sheetsBehind(w, h, `${fill(face)} ${border} ${rounding}`)
  return `<g class="shell" transform="translate(0 ${back})">${sheets}${body}</g>`
}

/** Draws wrapped text, with room between the lines for its size. */
export function lines(
  content: string[],
  x: number,
  y: number,
  color: Color,
  weight = 400,
  size = 13,
  options = '',
) {
  return content
    .map((line, i) => text(line, x, y + i * (size === 15 ? 20 : 18), color, weight, size, options))
    .join('')
}

function board(box: Content, facts: Facts, { ordinary, plate, waiting }: Plates) {
  const question = box.rows.some((row) => facts[row.id].state === 'waiting')
  function strip(y: number, height: number, highlight: boolean) {
    return `<rect x="10" y="${y}" width="${box.w - 20}" height="${height}" rx="2" ${fill(highlight ? waiting.face : ordinary.row)}/>`
  }
  const rows = box.rows
    .map((row) => {
      const state = facts[row.id].state,
        waits = state === 'waiting',
        p = waits ? waiting : plate
      return (
        strip(row.y, row.h, waits) +
        lines(row.lines, 20, row.y + 19, p.ink, 650) +
        status(state, box.w - 88, row.y + 19, p)
      )
    })
    .join('')
  const detail = box.details.find((d) => d.text === facts[box.id].detail)
  if (!detail) return rows
  return (
    rows +
    strip(box.detailY - 19, 18 * Math.max(...box.details.map((d) => d.lines.length)) + 10, question) +
    lines(detail.lines, 20, box.detailY, question ? waiting.ink : plate.ink, 550)
  )
}

/** Makes a name a link, unless the part opens a diagram instead. */
export function linked(n: Part, name: string) {
  return n.href && !n.inside
    ? `<a href="${escape(n.href)}" rel="noopener noreferrer">${name}</a>`
    : name
}

/** Says what a part opens, along its bottom edge. The explorer checks these words before it adds its button. */
export function opening(inside: Inside, w: number, bottom: number, inset: number, color: Color) {
  return text(insideText(inside), inset, bottom - 15, color, 650) +
    icon(glyphs.inside, w - 16 - inset, bottom - 28, color)
}

function content(n: Part, b: Content, facts: Facts, plates: Plates, p: Surface, center: boolean) {
  const fact = facts[n.id],
    held = !!fact.owner
  const kind = n.shape === 'pipe' ? 'queue' : n.kind
  const role = kind !== 'service'
  const titleEnd = b.titleY + (b.lines.length - 1) * 20
  let body = kind !== 'service' ? icon(held ? glyphs.lock : glyphs[kind], 14, b.titleY - 14, p.ink) : ''
  body += linked(n, lines(
    b.lines,
    center ? b.w / 2 : role ? 38 : 14,
    b.titleY,
    n.outside ? p.muted : p.ink,
    650,
    15,
    center ? 'text-anchor="middle"' : '',
  ))
  body += lines(b.subtitle, 14, titleEnd + 18, p.muted)
  if (n.status) body += status(fact.state, 14, titleEnd + 18 * b.subtitle.length + 23, p)
  if (b.rows.length) body += board(b, facts, plates)
  else if (fact.detail)
    body += lines(b.details.find((d) => d.text === fact.detail)!.lines, 14, b.detailY, p.ink)
  if (b.ownerLines) {
    if (held && !role) body += icon(glyphs.lock, 14, b.ownerY! - 14, p.ink)
    body += lines(
      b.ownerLines.find((o) => o.id === fact.owner)!.lines,
      held && !role ? 36 : 14,
      b.ownerY!,
      held ? p.ink : p.muted,
      600,
    )
  }
  if (n.inside) {
    const curved = circular(n.shape) || n.shape === 'pill'
    const inset = curved ? Math.max(0, (b.h - innerWidth(n.shape, b.h) - 24) / 2) : 0
    const bottom = b.h - (n.shape === 'document' ? 8 : inset)
    body += opening(n.inside, b.w, bottom, 14, p.action)
  }
  return body
}

/** Tells whether a box shows its name and nothing else, at every step. */
export function onlyName(n: Part, b: Box) {
  const { subtitle, rows, details, ownerLines } = b.content ?? b
  return (
    n.shape !== 'pipe' && n.kind === 'service' &&
    ![n.status, n.inside, ownerLines, subtitle.length, rows.length, details.length].some(Boolean)
  )
}

/** A board stays a board while it waits. Anything else that waits turns amber, a gateway too. */
/** What a part is drawn on: the board, amber while it waits, or ordinary paper. */
export function surfaceOf(n: Part, state: State): keyof Plates {
  if (n.rows.length) return 'plate'
  if (state === 'waiting') return 'waiting'
  return n.kind === 'gateway' ? 'plate' : 'ordinary'
}

/** The colors of the text on a part, which follow its fill in a still. */
export function lettering(p: Surface, ordinary: Plates['ordinary'], flat: boolean, kind?: Job, paint?: Part['paint']) {
  // In a still the words of a store or a queue are on its color.
  const printed = !flat || !kind || kind === 'gateway' ? p : {
    ...p,
    ink: ordinary[`${kind}Ink`],
    muted: ordinary[`${kind}Muted`],
    action: ordinary[`${kind}Action`],
  }
  if (!paint?.text) return printed
  const ink = own(paint.text, p.ink)
  return { ...printed, ink, muted: ink, action: flat && paint.fill ? ink : printed.action }
}

/** A settled plate keeps the exact same bounds as every other step. */
export function plate(n: Part, b: Box, facts: Facts, plates: Plates, centered: boolean, plain: boolean) {
  const fact = facts[n.id]
  const surface = surfaceOf(n, fact.state)
  const { ordinary, [surface]: p } = plates
  const paint = surface === 'waiting' ? undefined : n.paint
  const kind = surface === 'waiting' || paint?.fill ? undefined : job(n)
  const slab = paint?.fill ? own(paint.fill, p.face) : kind && ordinary[kind]
  const flat = plain && surface === 'ordinary'
  const printed = lettering(p, ordinary, flat, kind, paint)
  const outlineInk = { ...p, stroke: own(paint?.line, p.stroke) }
  // The text of a stack goes on its front sheet, which starts at the left of the box.
  const stack = n.shape === 'stacked'
  const w = stack ? b.w - 2 * sheet : innerWidth(n.shape, b.w)
  const inner = b.content ?? { ...b, w }
  const center = centered || (n.shape === 'diamond' && !b.content) || (w < b.w && !stack)
  const place = `translate(${stack ? 0 : (b.w - inner.w) / 2} ${(b.h - inner.h) / 2})`
  const halo =
    n.kind === 'external'
      ? `paint-order="stroke" ${stroke(flat && paint?.fill ? slab! : p.face)} stroke-width="3" stroke-linejoin="round"`
      : ''
  const start = `<g data-node="${escape(n.id)}" data-state="${fact.state}" transform="translate(${b.x} ${b.y})">`
  if (n.shape === 'note') return (
    start + noteOutline(n, b, ordinary, !flat, slab) +
    linked(n, lines(b.lines, 12, b.titleY, printed.ink)) +
    lines(b.subtitle, 12, b.titleY + 18 * b.lines.length, printed.muted) + '</g>'
  )
  return (
    start +
    outline(n, b, outlineInk, !!fact.owner, plain, !flat, slab) +
    `<g transform="${place}" ${halo}>` +
    content(n, inner, facts, plates, printed, center) +
    '</g></g>'
  )
}
