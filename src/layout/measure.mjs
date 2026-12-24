/** Reserve measured room for ownership, component outlines and changing status lines. */
import { circular, frame, innerWidth, slopeWidth } from '../outline.js'
import { insideText, oneLine } from '../contract.js'
import { footerWidth, measureBox, preferredWidth, nameWidth, wordWidth, labelWidth, ownerText, sheetsOf } from './type.mjs'
import { LayoutError } from './error.js'

/** Estimate 13px bold text with the same per-glyph envelope as the edge labels. */
export const textWidth = (value) => Math.ceil((labelWidth(value) * 13) / 12)

/** Smallest width that can hold a plain part, in CSS pixels. */
export const minimumWidth = 84

// Share of a diamond's width that its slanted sides take from the text.
const slope = 0.32

function ownerLabels(node, nodes) {
  if (!node.owners?.length) return []
  return [null, ...new Set(node.owners)].map((id) => ({
    id,
    label: id === null ? 'Free' : 'Locked by ' + oneLine(nodes.get(id).label),
  }))
}

/** The front sheet of a stack is an ordinary part. */
const frontOf = (node) => ({ ...node, shape: 'square' })

/** Moves what a front sheet holds down by the sheets that show above it. */
function behind(front, sheets) {
  return {
    ...front,
    w: front.w + sheets,
    h: front.h + sheets,
    titleY: front.titleY + sheets,
    detailY: front.detailY + sheets,
    rows: front.rows.map((row) => ({ ...row, y: row.y + sheets })),
    ...(front.ownerLines && { ownerY: front.ownerY + sheets }),
  }
}

/** Sizes a note, which holds nothing but its text. */
function measureNote(node, nodes, width) {
  const box = measureBox(node, nodes, width)
  const rest = 18 * (box.lines.length - 1 + box.subtitle.length)
  return { ...box, titleY: 21, h: 34 + rest }
}

/** The room an outline with a curved or slanted side keeps for a status or for what the part opens. */
function leastFooter(node) {
  return node.status || node.inside ? Math.max(124, footerWidth(node)) : 0
}

/** Choose a width before measuring the actual wrapped height. */
export function naturalWidth(node, nodes, compact, tight, snug, split) {
  if (node.shape === 'stacked')
    return sheetsOf(node) + naturalWidth(frontOf(node), nodes, compact, tight, snug, split)
  const owner = Math.max(
    0,
    ...ownerLabels(node, nodes).map((o) => textWidth(o.label) + (node.kind === 'service' ? 50 : 28)),
  )
  const name = tight
    ? nameWidth(node, snug)
    : Math.ceil(labelWidth(node.label) * 1.25) + (node.shape === 'pipe' ? 56 : node.kind === 'service' ? 28 : 52)
  const subtitle = textWidth(node.subtitle) + 28
  const details = Math.max(0, ...node.details.map((d) => textWidth(d) + 28))
  if (node.shape === 'diamond') {
    const word = split ? 0 : Math.ceil(wordWidth(node) / (1 - slope)) + 1
    return Math.min(260, Math.max(node.status || node.inside ? 240 : 180, name + 50, word))
  }
  if (circular(node.shape) || node.shape === 'pill') {
    const ring = node.shape === 'ring' ? 2 * frame : 0
    const min = node.shape === 'pill' ? (compact ? 96 : 140) : node.shape === 'ring' ? 72 : 64
    // A circle is as high as it is wide, so its name wraps between words before the circle grows.
    const label = circular(node.shape) ? wordWidth(node) : nameWidth(node)
    const text = Math.max(label, owner, subtitle, details, leastFooter(node))
    let width = Math.max(min, Math.min(228, Math.ceil(text * Math.SQRT2) + ring))
    // Extra lines, including an owner's name, can need a larger diameter than the longest word.
    while (!fitsCurve(node, nodes, width)) width += 8
    return width
  }
  if (node.shape === 'hexagon' || node.shape === 'slanted') {
    const text = Math.max(nameWidth(node), owner, subtitle, details, leastFooter(node))
    return Math.min(300, Math.max(compact ? 96 : 140, text + 2 * slopeWidth))
  }
  const base = Math.min(300, Math.max(preferredWidth(node, nodes), owner))
  if (!compact || node.rows.length) return base
  return Math.min(
    base,
    Math.max(
      owner,
      name,
      subtitle,
      details,
      node.status ? 124 : tight ? 84 : 96,
      node.inside ? textWidth(insideText(node.inside)) + 56 : 0,
    ),
  )
}

/**
 * Size the complete state envelope once, including ownership independent of work state.
 * @throws {LayoutError} When the available slot cannot contain the part.
 */
export function measure(node, nodes, width, snug) {
  if (width < (circular(node.shape) ? 64 : minimumWidth))
    throw new LayoutError('No room for ' + oneLine(node.label) + '.', 'Widen the diagram or split the graph.')
  if (circular(node.shape) || node.shape === 'pill') {
    const box = fitsCurve(node, nodes, width)
    if (box) return box
    throw new LayoutError('The text does not fit the curved outline.', 'Widen the diagram or shorten the label.')
  }
  const box = measurePart(node, nodes, innerWidth(node.shape, width), snug)
  box.w = width
  if (node.shape === 'document') box.h += 8
  return box
}

/** The corners of the text block must fit within the central square, even on the busiest step. */
function fitsCurve(node, nodes, width) {
  const inner = innerWidth(node.shape, width)
  const box = measurePart(node, nodes, inner)
  // The ordinary plate already has 12 px clear at the top and bottom of its text.
  const needed = box.h - 24
  if (needed > inner) return
  const h = node.shape === 'pill' ? Math.max(54, box.h, Math.ceil(needed * Math.SQRT2)) : width
  if (h > width) return
  const shift = (h - box.h) / 2
  box.titleY += shift
  box.detailY += shift
  if (box.ownerLines) box.ownerY += shift
  return { ...box, w: width, h }
}

function measurePart(node, nodes, width, snug) {
  if (node.shape === 'note') return measureNote(node, nodes, width)
  if (node.shape === 'stacked')
    return behind(measurePart(frontOf(node), nodes, width - sheetsOf(node), snug), sheetsOf(node))
  const decision = node.shape === 'diamond'
  const cap = node.shape === 'cylinder' ? 11 : 0
  if (decision && (node.subtitle || node.status || node.inside || node.owners?.length || node.rows.length)) {
    const content = measure({ ...node, shape: 'square' }, nodes, Math.floor(width / 2))
    return { ...content, w: width, h: 2 * content.h + 12, content }
  }
  const inset = decision ? Math.floor(width * slope) : 0
  const box = measureBox(node, nodes, width - inset, snug)
  const plain = !node.status && !node.subtitle && !node.inside && !node.rows.length && !node.owners?.length
  box.w = width
  const min = ['hexagon', 'slanted', 'pipe', 'framed'].includes(node.shape) ? 54 : 48
  box.h = Math.max(box.h, min) + cap
  box.detailY += cap
  if (decision) box.h = Math.max(90, box.h * 2 + 18)
  box.titleY = plain ? (box.h + cap) / 2 + 5 - 10 * (box.lines.length - 1) : 25 + cap
  if (node.owners?.length) {
    box.ownerLines = ownerLabels(node, nodes).map(({ id, label }) => ({
      id,
      lines: ownerText(label, width - (node.kind === 'service' ? 50 : 28)),
    }))
    const n = Math.max(...box.ownerLines.map((o) => o.lines.length))
    box.ownerY = box.h + 4 - (node.inside ? 28 : 0)
    box.h += n * 18 + 3
  }
  return box
}

/** From the outline of a state to its name, on both sides. */
const stateInset = 16
/** What the name of a state gives up to the word "Now", in a story. */
export const nowRoom = 60
/** The widest a state gets in a wide drawing. */
const widestState = 240
/** What measureBox keeps free beside a name, and beside a subtitle. */
const plateInset = 28
/** The line under the name of a state that says what it opens. Its baseline is 15 px above the bottom. */
const insideLine = 28

/** The least width of a state that says what it opens, with the arrow after it. Nothing for any other. */
export const openingWidth = (node) => (node.inside ? textWidth(insideText(node.inside)) + 56 : 0)

/** The width that keeps a name's words whole beside "Now", up to the same limit as on a wide page. */
export const storyWordWidth = (node) => Math.min(widestState, wordWidth(node) - plateInset + 2 * stateInset + nowRoom)

/** The width a state takes on a wide page: its name on one line, when that fits. */
export function stateWidth(node, playing) {
  const beside = 2 * stateInset + (playing ? nowRoom : 0)
  const name = nameWidth(node) - plateInset + beside
  const subtitle = node.subtitle ? textWidth(node.subtitle) + 2 * stateInset : 0
  return Math.min(widestState, Math.max(minimumWidth, name, subtitle, openingWidth(node)))
}

/**
 * Sizes a state: 52 px high with a name of one line, and more for each further line of either text, and for
 * what it opens.
 */
export function measureState(state, nodes, width, playing) {
  // A name can be narrower than what the state opens, which has a line of its own.
  const node = { ...state, inside: null }
  const beside = 2 * stateInset + (playing ? nowRoom : 0)
  const { lines } = measureBox(node, nodes, width - beside + plateInset)
  const { subtitle } = measureBox(node, nodes, width - 2 * stateInset + plateInset)
  const h = 52 + 20 * (lines.length - 1) + 18 * subtitle.length + (state.inside ? insideLine : 0)
  return { id: node.id, w: width, h, lines, subtitle, titleY: 31, detailY: h, details: [], rows: [] }
}

/** The most lines of text on one link that a page can carry. */
const mostTextLines = 5

/**
 * Wraps link text to a width, even when it is short. It grows wider only when it would take too many lines.
 * Owners are written a size larger in the same weight, so their wrapping does for link text at that ratio.
 */
export function wrapBeside(text, width) {
  const lines = ownerText(text, 1 + ((width - 1) * 13) / 12)
  return lines.length > mostTextLines ? wrapBeside(text, width + 8) : lines
}
