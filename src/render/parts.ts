/**
 * Draws a part with the story information inside it, and the groups around parts. Every type of diagram that plays
 * loads this file, so the groups add no download of their own.
 */
import { heading, insideText } from '../contract.js'
import type { Box, Content, Diagram, Facts, Geometry, Inside, Part, State } from '../contract.js'
import { groupsAround } from '../groups.js'
import { circular, fold, innerWidth, sheet } from '../outline.js'
import { paths, second } from './outlines.js'
import { ground, job, type Job } from '../color/jobs.js'
import type { DrawnLook } from './look.js'
import type { Shape } from './print.js'
import { glyphs, marks } from './glyphs.js'
import { escape, text } from './text.js'
import { fill, own, stroke, type Color, type Plates, type Surface, type SurfaceName } from './plates.js'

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

/** The two sheets behind a stack, the furthest first. */
function sheetsBehind(w: number, h: number, look: string) {
  return [2, 1]
    .map((n) => `<rect transform="translate(${n * sheet} ${-n * sheet})" width="${w}" height="${h}" ${look}/>`)
    .join('')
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
export function outline(
  n: Part, box: Box, p: Surface, held: boolean, plain: boolean, edge: boolean, slab: Color | undefined, look: DrawnLook,
) {
  const back = n.shape === 'stacked' ? 2 * sheet : 0
  const w = box.w - back, h = box.h - back
  const note = n.shape === 'note'
  const color = held ? p.ink : n.outside && !n.paint?.line && !note ? p.muted : p.stroke
  const weight = note ? look.line.area : held ? look.line.held : n.inside ? look.line.opens : look.line.rest
  const dash = n.outside ? '5 4' : undefined
  const line = { color, weight, dash, extra: note ? 'stroke-linejoin="round"' : undefined }
  const face = note ? p.tint : n.outside && !slab ? p.outside : plain && n.shape === 'diamond' ? p.tint : p.face
  const capsule = circular(n.shape) || n.shape === 'pill'
  const rounding = `rx="${capsule ? h / 2 : n.shape === 'round' ? 14 : look.corner.part}"`
  const path = note ? {
    face: `M0 0H${w - fold}L${w} ${fold}V${h}H0Z`,
    inner: `M${w - fold} 0V${fold}H${w}`,
  } : paths(n.shape, w, h, look.corner.part)
  const shape: Shape = {
    tag: path ? 'path' : 'rect',
    geometry: path ? `d="${path.face}"` : `width="${w}" height="${h}" ${rounding}`,
    box: { x: 0, y: 0, w, h }, size: 'part', by: 6, color: slab, authored: slab?.token === 'own', face, line, edge,
    inner: path?.inner
      ? { kind: 'lid', tag: 'path', geometry: `d="${path.inner}"`, dashed: note }
      : second(n.shape, w, h),
  }
  let body = look.print.draw(shape, look.ground)
  if (!path && n.kind === 'external') body += hatching(w, h, p.hatch)
  if (!back) return body
  const border = `${stroke(color)} stroke-width="${weight}" ${dash ? `stroke-dasharray="${dash}"` : ''}`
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

function board(box: Content, facts: Facts, { ordinary, plate, waiting, look }: Plates) {
  const question = box.rows.some((row) => facts[row.id].state === 'waiting')
  function strip(y: number, height: number, highlight: boolean) {
    return `<rect x="10" y="${y}" width="${box.w - 20}" height="${height}" rx="${look.corner.row}" ${fill(highlight ? waiting.face : ordinary.row)}/>`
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
export function surfaceOf(n: Part, state: State): SurfaceName {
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
  let printed = lettering(p, ordinary, flat, kind, paint)
  if (flat && kind && plates.look.onPrint)
    printed = plates.look.onPrint(printed, kind, plates.look, n.shape === 'diamond')
  const pen = n.shape === 'note' ? ordinary.border : p.stroke
  const outlineInk = { ...p, stroke: own(paint?.line, pen) }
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
  const body = outline(n, b, outlineInk, !!fact.owner, plain, !flat, slab, plates.look)
  if (n.shape === 'note') return (
    start + body +
    linked(n, lines(b.lines, 12, b.titleY, printed.ink)) +
    lines(b.subtitle, 12, b.titleY + 18 * b.lines.length, printed.muted) + '</g>'
  )
  return (
    start +
    body +
    `<g transform="${place}" ${halo}>` +
    content(n, inner, facts, plates, printed, center) +
    '</g></g>'
  )
}

/**
 * Draws the groups of a view, the outer ones first.
 *
 * @param current - The words for a current group, empty if a state within it says where we are.
 */
export function enclosures(
  view: Diagram,
  layout: 'wide' | 'compact',
  p: Plates['ordinary'],
  look: DrawnLook,
  current?: (area: Geometry['groups'][number]) => string | undefined,
) {
  const nested = view.type === 'state' || view.groups.some((group) => group.parent)
  const areas = view.layouts[layout].groups
  const groups = new Map(view.groups.map((g) => [g.id, g]))
  const level = (id: string) => groupsAround(view.groups, id).length
  const slip = nested && layout === 'compact' ? 6 : 9
  // A link can put a group inside one whose header comes later. Paint all grounds before inner outlines.
  const ordered = nested ? areas.toSorted((a, b) => level(a.id) - level(b.id)) : areas
  return ordered.map((g) => {
    const group = groups.get(g.id)!
    const word = current?.(g)
    const now = word !== undefined
    const paint = group.paint
    const frame = look.print.draw({
      tag: 'rect', box: g, size: 'area', by: slip, current: now,
      geometry: `x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${look.corner.area}"`,
      color: group.parent && !paint?.fill ? undefined : own(paint?.fill, p[ground(group, view)]),
      authored: !!paint?.fill,
      line: {
        color: now ? p.action : own(paint?.line, p.border),
        weight: now ? look.line.current : look.line.area,
      },
    }, look.ground)
    const [weight, size] = group.region ? [400, 13] : [650, nested ? 14 : 13]
    return (
      `<g data-group="${escape(g.id)}">${frame}` +
      text(heading(group), g.headingX, g.headingY, own(group.paint?.text, p.heading), weight, size) +
      (word ?? '') +
      '</g>'
    )
  }).join('')
}
