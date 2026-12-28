/**
 * Draws what a sequence has besides names and messages: blocks, grounds, bars, notes, boxes, and the crosses
 * where lines end. Colors for branches and grounds, and branches that didn't play, join in `walk`.
 */
import { heading } from '../contract.js'
import type { Branch, Diagram, Geometry, Moment, Rect, SequenceGeometry, SequenceItem } from '../contract.js'
import { fold, messageLine } from '../outline.js'
import { phoneFrameOffset, playedMarks } from '../payload/sequence-geometry.js'
import { branchWords, notTaken } from '../sequence-words.js'
import type { DrawnLook } from './look.js'
import { escape, text } from './text.js'
import { ground } from '../color/jobs.js'
import { fill, inkPair, own, stroke, type Color, type Plates } from './plates.js'
import type { Shape } from './print.js'
import type { Quiet } from './sequence-states.js'

type Ink = Plates['ordinary']
type Frame = SequenceGeometry['frames'][number]

/** How far the color of a branch or a box slips out from under its outline. */
const slip = { wide: 9, phone: phoneFrameOffset }
/** A usual character at 13 px. The outline of a label covers what this leaves out. */
const usualCharacter = 6.3
const noteLine = 18

/** The marks of a sequence, in the layers that lifelines and messages go between. */
export interface Blocks {
  /** Under the lifelines, outermost first. */
  areas: string
  /** Over the lifelines, under the messages. */
  bars: string
  /** Over the messages. */
  headings: string
  notes: string
  /** What each message lies on, by its key, so its text can cover the lines it crosses. */
  beneath: Map<string, Color>
  /** Participants that a message creates. */
  created: Set<string>
  skipped: Set<string>
  skippedEnds: Set<string>
  states: Map<string, Extract<SequenceItem, { type: 'state' }>>
}

/** The ink of text and an outline in the color it lies on, which hides the lines that pass behind it. */
export function covering(ink: Color, on: Color): [fill: string, halo: string] {
  const [filled, lined] = inkPair(ink, on)
  return [filled, `paint-order="stroke" ${lined} stroke-width="5" stroke-linejoin="round"`]
}

/** Writes a line of text that covers what passes behind it. */
export function textOver(line: string, x: number, y: number, ink: Color, on: Color, weight = 400, anchor = '') {
  const [filled, halo] = covering(ink, on)
  return `<text x="${x}" y="${y}" ${filled} font-size="13" font-weight="${weight}" ${anchor}${halo}>` +
    `${escape(line.normalize('NFC'))}</text>`
}

const place = ({ x, y, w, h }: Rect) => `x="${x}" y="${y}" width="${w}" height="${h}"`

/** A block or a box. Its ground slips out from under it, and without one it's only an outline. */
function area(
  rect: Rect, by: number, { print, ground, corner, line }: DrawnLook, color: Color,
  inside: Pick<Shape, 'color' | 'authored'> = {},
) {
  return print.draw({
    tag: 'rect', geometry: `${place(rect)} rx="${corner.area}"`, box: rect, size: 'area', by,
    line: { color, weight: line.area }, ...inside,
  }, ground)
}

const byId = <T extends Rect>(areas: T[]) => new Map(areas.map((area) => [area.id, area]))

/** Only an outermost branch has a ground of its own. */
function branchArea(frame: Frame, by: number, { ordinary: p, look }: Plates, quiet?: Quiet) {
  return area(frame, by, look, quiet?.line ?? p.border, frame.level || quiet ? {} : { color: p.workGround })
}

/** Writes Relay's words and then the author's, on a patch that covers the lifelines behind them. */
function branchHeading({ x, w, heading }: Frame, lead: string, on: Color, p: Ink, quiet?: Quiet) {
  const [first = '', ...rest] = heading.lines
  const written = [lead + first, ...rest]
  const ink = quiet?.words ?? p.heading
  const muted = quiet?.words ?? p.muted
  const [filled, halo] = covering(ink, on)
  return written.map((line, i) => {
    const suffix = quiet && i === written.length - 1 ? notTaken : ''
    line += suffix
    const y = heading.y + i * messageLine
    const cover = Math.min([...line].length * usualCharacter + 6, x + w - heading.x)
    const patch = `<rect x="${heading.x - 4}" y="${y - 11}" width="${cover}" height="16" ${fill(on)}/>`
    const words = i ? written[i] : first
    return (
      patch +
      `<text x="${heading.x}" y="${y}" font-size="13" ${filled} ${halo}>` +
      (i ? '' : `<tspan ${fill(muted)} font-weight="400">${escape(lead)}</tspan>`) +
      (words && `<tspan font-weight="650">${escape(words.normalize('NFC'))}</tspan>`) +
      (suffix && `<tspan font-weight="400">${suffix}</tspan>`) +
      '</text>'
    )
  }).join('')
}

function bar(busy: Rect, { ordinary: p, look }: Plates, quiet?: Quiet) {
  return `<rect ${place(busy)} ${fill(p.face)} ${stroke(quiet?.line ?? p.stroke)} stroke-width="${look.line.rest}"/>`
}

/** A pale sheet with its corner folded down, like a note in a flowchart. */
function note(
  { x, y, w, h, lines }: SequenceGeometry['notes'][number], { ordinary: p, look }: Plates, ink: Color, quiet?: Quiet,
) {
  const corner = x + w - fold
  const sheet = look.print.draw({
    tag: 'path', geometry: `d="M${x} ${y}H${corner}L${x + w} ${y + fold}V${y + h}H${x}Z"`, box: { x, y, w, h },
    size: 'part', by: 6, face: quiet ? p.face : p.tint,
    line: { color: quiet?.line ?? p.border, weight: look.line.area, extra: 'stroke-linejoin="round"' },
    inner: { kind: 'lid', tag: 'path', geometry: `d="M${corner} ${y}V${y + fold}H${x + w}"` },
  }, look.ground)
  return (
    // Only a participant has a face that a page looks for.
    sheet.replace(' class="face"', '') +
    lines.map((words, i) => text(words, x + 12, y + 21 + i * noteLine, ink)).join('')
  )
}

/** Draws everything the items open, except messages, names and crosses. */
export function blocks(view: Diagram, { sequence }: Geometry, plates: Plates, moment: Moment, quiet: Quiet): Blocks {
  const { ordinary: p, look } = plates
  const { names, ...marks } = sequence!
  const by = names ? slip.phone : slip.wide
  const branchGround = look.print.patch?.(p.workGround, look.ground) ?? p.workGround
  const frames = byId(marks.frames)
  const grounds = byId(marks.grounds)
  const bars = byId(marks.bars)
  const notes = byId(marks.notes)
  const preceding = moment && notes.size ? playedMarks(view).notes : undefined
  const drawn: Blocks = {
    areas: '', bars: '', headings: '', notes: '', beneath: new Map(), created: new Set(),
    skipped: new Set(), skippedEnds: new Set(), states: new Map(),
  }

  function branch({ key, text, items }: Branch, lead: string, on: Color, faded?: Quiet) {
    const frame = frames.get(key)!
    const inner = frame.level || faded ? on : branchGround
    drawn.areas += branchArea(frame, by, plates, faded)
    if (lead || text) drawn.headings += branchHeading(frame, lead, inner, p, faded)
    walk(items, inner, faded)
  }

  function walk(items: SequenceItem[], on: Color, faded?: Quiet) {
    for (const item of items) {
      switch (item.type) {
        case 'message':
          if (faded) drawn.skipped.add(item.key)
          drawn.beneath.set(item.key, on)
          break
        case 'end':
          if (faded) drawn.skippedEnds.add(item.part)
          break
        case 'state':
          drawn.states.set(item.key, item)
          break
        case 'create':
          drawn.created.add(item.part)
          break
        case 'busy':
          if (item.on) drawn.bars += bar(bars.get(item.key)!, plates, faded)
          break
        case 'note': {
          const key = preceding?.get(item.key)
          const later = moment && key && !moment.current.includes(key) && !moment.past.includes(key)
          drawn.notes += note(notes.get(item.key)!, plates, faded?.words ?? (later ? p.muted : p.ink), faded)
          break
        }
        case 'ground': {
          // One ground in another goes back to paper, so both can be seen.
          const color = own(item.color, on.token === 'tint' ? p.paper : p.tint)
          if (!faded) drawn.areas += `<rect ${place(grounds.get(item.key)!)} rx="${look.corner.part}" ${fill(color)}/>`
          walk(item.items, faded ? on : item.color ? p.paper : color, faded)
          break
        }
        case 'block':
          for (const [i, path] of item.branches.entries()) {
            const lead = branchWords(item.kind, i, item.branches.length, path.text)
            branch(path, lead, on, moment && path.taken === false ? quiet : faded)
          }
      }
    }
  }
  walk(view.sequence!.items, p.paper)
  return drawn
}

/** Marks where a participant ends, with the words layout wrote beside it. */
export function crosses(
  { lines }: SequenceGeometry, on: (part: string) => Color, { ordinary: p, look }: Plates,
  skipped: Set<string>, fade: Quiet,
) {
  return lines.map(({ part, x, bottom, ended }) => {
    if (!ended) return ''
    const quiet = skipped.has(part) ? fade : undefined
    const words = ended.lines.map((line, i) =>
      textOver(line, ended.x, ended.y + i * messageLine, quiet?.words ?? p.muted, on(part)),
    )
    return (
      `<path d="M${x - 6} ${bottom - 6}l12 12m0 -12l-12 12" fill="none" ${stroke(quiet?.line ?? p.stroke)} ` +
      `stroke-width="${look.line.opens}" stroke-linecap="round"/>${words.join('')}`
    )
  }).join('')
}

/** Frames the names of each box, with its own name on the outline when it fits. The legend has the others. */
export function boxes(view: Diagram, { width, groups, sequence }: Geometry, { ordinary: p, look }: Plates) {
  if (sequence!.names === 'staggered') return ''
  const boxed = new Map(view.groups.map((group) => [group.id, group]))
  return groups.map((box) => {
    const group = boxed.get(box.id)!
    // On a phone a box can reach the edge of the drawing, which would cut its color off.
    const by = Math.min(slip.wide, width - box.x - box.w)
    const background = own(group.paint?.fill, p[ground(group, view)])
    const authored = !!group.paint?.fill
    const frame = area(box, by, look, own(group.paint?.line, p.border), { color: background, authored })
    if (box.listed) return frame
    if (!group.label) return `<g data-group="${escape(box.id)}">${frame}</g>`
    const { headingX: x, headingY: y, headingWidth } = box
    return (
      `<g data-group="${escape(box.id)}">${frame}` +
      `<rect x="${x - 4}" y="${y - 13}" width="${headingWidth}" height="16" ${fill(p.paper)}/>` +
      `${text(heading(group), x, y, p.heading, 650)}</g>`
    )
  }).join('')
}
