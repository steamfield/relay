/** Shows which part a click would open: a sheet in the part's own shape slips out from under it. */
import { scaleOf } from '../player/scale.js'

/** How far the sheet reaches past everything the part is drawn with, in the drawing's own pixels. */
const reach = 4

/**
 * How far the color or the side of a part is below its face already, on screen. Both are drawn before its words.
 * What reaches out as far on the left, such as a cross on each corner, doesn't count.
 */
function slipOf(part: Element, face: Element) {
  const drawn = [...part.children]
  const boxes = drawn.slice(0, drawn.findIndex((child) => child.contains(face)) + 1)
    .map((child) => child.getBoundingClientRect())
  const { left, bottom } = face.getBoundingClientRect()
  return Math.max(0, Math.max(...boxes.map((box) => box.bottom)) - bottom - left + Math.min(...boxes.map((box) => box.left)))
}

/** Puts a sheet under the links, so it covers neither a line nor its words. */
function layUnder(map: HTMLElement, part: Element, face: SVGGraphicsElement) {
  const sheet = face.cloneNode(true) as Element
  // With these the sheet would follow the colors of the part.
  for (const name of ['data-fill', 'data-stroke', 'style']) sheet.removeAttribute(name)
  sheet.setAttribute('class', 'relay-under')
  const link = part.parentElement!.querySelector(':scope > [data-route]')
  // A faded part would let a sheet outside it show through.
  if (Number(getComputedStyle(part).opacity) < 1) part.prepend(sheet)
  else if (link && link.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING) link.before(sheet)
  else part.before(sheet)
  const { a, b, c, d, e, f } = (sheet.parentNode as SVGGraphicsElement).getCTM()!.inverse().multiply(face.getCTM()!)
  const by = slipOf(part, face) / scaleOf(map) + reach
  sheet.setAttribute('transform', `matrix(${[a, b, c, d, e + by, f + by].join(' ')})`)
}

/**
 * Lifts `part` and puts down the one that was up. A group, a task of a plan and a pinned name are only marked, for
 * the stylesheet.
 *
 * @param part - What is drawn for a part, a group or a pinned name. Without one nothing stays up.
 */
export function lift(map: HTMLElement, part?: Element | null) {
  for (const old of map.querySelectorAll('.relay-under')) old.remove()
  for (const old of map.querySelectorAll('[data-lifted]')) old.removeAttribute('data-lifted')
  if (!part) return
  part.setAttribute('data-lifted', '')
  const face = part.matches('[data-node]') && part.querySelector<SVGGraphicsElement>('.face')
  // The face of a task is clear and as large as its row, with the bar behind it.
  if (face && face.getAttribute('fill') !== 'none') layUnder(map, part, face)
}
