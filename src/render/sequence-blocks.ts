/**
 * Draws what a sequence has besides names and messages: blocks, grounds, bars, notes, boxes, and the crosses
 * where lines end. Colors for branches and grounds, and branches that didn't play, join in `walk`.
 */
import { heading } from '../contract.js'
import type { Branch, Diagram, Geometry, Rect, SequenceGeometry, SequenceItem } from '../contract.js'
import { fold, messageLine } from '../outline.js'
import { branchWords } from '../sequence-words.js'
import { escape, text } from './ink.js'
import { ground, offset } from './parts.js'
import { fill, own, stroke, type Color, type Plates } from './plates.js'

type Ink = Plates['ordinary']
type Frame = SequenceGeometry['frames'][number]

/** How far the color of a branch or a box slips out from under its outline. */
const slip = { wide: 9, phone: 6 }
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
}

/** Outlines text in the color it lies on, which hides the lines that pass behind it. */
export function halo(color: Color) {
  return `paint-order="stroke" ${stroke(color)} stroke-width="5" stroke-linejoin="round"`
}

const place = ({ x, y, w, h }: Rect) => `x="${x}" y="${y}" width="${w}" height="${h}"`
const byId = <T extends Rect>(areas: T[]) => new Map(areas.map((area) => [area.id, area]))

/** Only an outermost branch has a ground of its own. */
function branchArea(frame: Frame, by: number, p: Ink) {
  const shape = `${place(frame)} rx="7"`
  const line = stroke(p.border)
  return frame.level ? `<rect fill="none" ${line} ${shape}/>` : offset('rect', shape, by, p.workGround, undefined, line)
}

/** Writes Relay's words and then the author's, on a patch that covers the lifelines behind them. */
function branchHeading({ x, w, heading }: Frame, lead: string, on: Color, p: Ink) {
  const [first = '', ...rest] = heading.lines
  const written = [lead + first, ...rest]
  return written.map((line, i) => {
    const y = heading.y + i * messageLine
    const cover = Math.min([...line].length * usualCharacter + 6, x + w - heading.x)
    const patch = `<rect x="${heading.x - 4}" y="${y - 11}" width="${cover}" height="16" ${fill(on)}/>`
    if (i) return patch + text(line, heading.x, y, p.heading, 650, 13, halo(on))
    return (
      patch +
      `<text x="${heading.x}" y="${y}" font-size="13" ${fill(p.heading)} ${halo(on)}>` +
      `<tspan ${fill(p.muted)} font-weight="400">${escape(lead)}</tspan>` +
      (first && `<tspan font-weight="650">${escape(first.normalize('NFC'))}</tspan>`) +
      '</text>'
    )
  }).join('')
}

function bar(area: Rect, p: Ink) {
  return `<rect ${place(area)} ${fill(p.face)} ${stroke(p.stroke)} stroke-width="1.25"/>`
}

/** A pale sheet with its corner folded down, like a note in a flowchart. */
function note({ x, y, w, h, lines }: SequenceGeometry['notes'][number], p: Ink) {
  const line = `${stroke(p.border)} stroke-linejoin="round"`
  const corner = x + w - fold
  return (
    `<path d="M${x} ${y}H${corner}L${x + w} ${y + fold}V${y + h}H${x}Z" ${fill(p.tint)} ${line}/>` +
    `<path d="M${corner} ${y}V${y + fold}H${x + w}" fill="none" ${line}/>` +
    lines.map((words, i) => text(words, x + 12, y + 21 + i * noteLine, p.ink)).join('')
  )
}

/** Draws everything the items open, except messages, names and crosses. */
export function blocks(view: Diagram, { sequence }: Geometry, p: Ink): Blocks {
  const { names, ...marks } = sequence!
  const by = names ? slip.phone : slip.wide
  const frames = byId(marks.frames)
  const grounds = byId(marks.grounds)
  const bars = byId(marks.bars)
  const notes = byId(marks.notes)
  const drawn: Blocks = { areas: '', bars: '', headings: '', notes: '', beneath: new Map(), created: new Set() }

  function branch({ key, text, items }: Branch, lead: string, on: Color) {
    const frame = frames.get(key)!
    const inner = frame.level ? on : p.workGround
    drawn.areas += branchArea(frame, by, p)
    if (lead || text) drawn.headings += branchHeading(frame, lead, inner, p)
    walk(items, inner)
  }

  function walk(items: SequenceItem[], on: Color) {
    for (const item of items) {
      switch (item.type) {
        case 'message':
          drawn.beneath.set(item.key, on)
          break
        case 'create':
          drawn.created.add(item.part)
          break
        case 'busy':
          if (item.on) drawn.bars += bar(bars.get(item.key)!, p)
          break
        case 'note':
          drawn.notes += note(notes.get(item.key)!, p)
          break
        case 'ground': {
          // One ground in another goes back to paper, so both can be seen.
          const color = own(item.color, on.token === 'tint' ? p.paper : p.tint)
          drawn.areas += `<rect ${place(grounds.get(item.key)!)} rx="4" ${fill(color)}/>`
          walk(item.items, item.color ? p.paper : color)
          break
        }
        case 'block':
          for (const [i, path] of item.branches.entries())
            branch(path, branchWords(item.kind, i, item.branches.length, path.text), on)
      }
    }
  }
  walk(view.sequence!.items, p.paper)
  return drawn
}

/** Marks where a participant ends, with the words layout wrote beside it. */
export function crosses({ lines }: SequenceGeometry, on: (part: string) => Color, p: Ink) {
  return lines.map(({ part, x, bottom, ended }) => {
    if (!ended) return ''
    const words = ended.lines.map((line, i) =>
      text(line, ended.x, ended.y + i * messageLine, p.muted, 400, 13, halo(on(part))),
    )
    return (
      `<path d="M${x - 6} ${bottom - 6}l12 12m0 -12l-12 12" fill="none" ${stroke(p.stroke)} ` +
      `stroke-width="2" stroke-linecap="round"/>${words.join('')}`
    )
  }).join('')
}

/** Frames the names of each box, with its own name on the outline when it fits. The legend has the others. */
export function boxes(view: Diagram, { width, groups, sequence }: Geometry, p: Ink) {
  if (sequence!.names === 'staggered') return ''
  const boxed = new Map(view.groups.map((group) => [group.id, group]))
  return groups.map((area) => {
    const group = boxed.get(area.id)!
    // On a phone a box can reach the edge of the drawing, which would cut its color off.
    const by = Math.min(slip.wide, width - area.x - area.w)
    const background = own(group.paint?.fill, p[ground(group, view)])
    const line = stroke(own(group.paint?.line, p.border))
    const frame = offset('rect', `${place(area)} rx="7"`, by, background, undefined, line)
    if (area.listed) return frame
    if (!group.label) return `<g data-group="${escape(area.id)}">${frame}</g>`
    const { headingX: x, headingY: y, headingWidth } = area
    return (
      `<g data-group="${escape(area.id)}">${frame}` +
      `<rect x="${x - 4}" y="${y - 13}" width="${headingWidth}" height="16" ${fill(p.paper)}/>` +
      `${text(heading(group), x, y, p.heading, 650)}</g>`
    )
  }).join('')
}
