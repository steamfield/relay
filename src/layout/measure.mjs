/** Reserve measured room for ownership, component outlines and changing status lines. */
import { measureBox, preferredWidth, nameWidth, wordWidth, labelWidth, ownerText } from './type.mjs'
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
    label: id === null ? 'Free' : 'Locked by ' + nodes.get(id).label,
  }))
}

/** Choose a width before measuring the actual wrapped height. */
export function naturalWidth(node, nodes, compact, tight, snug, split) {
  const owner = Math.max(
    0,
    ...ownerLabels(node, nodes).map((o) => textWidth(o.label) + (node.kind === 'service' ? 50 : 28)),
  )
  const name = tight
    ? nameWidth(node, snug)
    : Math.ceil(labelWidth(node.label) * 1.25) + (node.kind === 'service' ? 28 : 52)
  const subtitle = textWidth(node.subtitle) + 28
  const details = Math.max(0, ...node.details.map((d) => textWidth(d) + 28))
  if (node.shape === 'diamond') {
    const word = split ? 0 : Math.ceil(wordWidth(node) / (1 - slope)) + 1
    return Math.min(260, Math.max(node.status || node.inside ? 240 : 180, name + 50, word))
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
      node.inside ? textWidth(node.inside + ' inside') + 56 : 0,
    ),
  )
}

/**
 * Size the complete state envelope once, including ownership independent of work state.
 * @throws {LayoutError} When the available slot cannot contain the part.
 */
export function measure(node, nodes, width, snug) {
  if (width < minimumWidth)
    throw new LayoutError('No room for ' + node.label + '.', 'Widen the diagram or split the graph.')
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
  box.h = Math.max(box.h, 48) + cap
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
