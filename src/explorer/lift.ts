/** Shows which part a click would open: a sheet in the part's own shape slips out from under it. */

/** How far the sheet reaches past everything the part is drawn with, in the drawing's own pixels. */
const reach = 4

const boxOf = (drawn: Element) => (drawn as SVGGraphicsElement).getBBox()

/**
 * How far the color or the side of a part is from its face already. Both are drawn before its words, and only
 * below and to the right. What reaches out on the left too, such as a cross on each corner, doesn't count.
 */
function slipOf(part: Element, face: Element) {
  const drawn = [...part.children]
  const boxes = drawn.slice(0, drawn.findIndex((child) => child.contains(face)) + 1).map(boxOf)
  const { x, width } = boxOf(face)
  const left = x - Math.min(...boxes.map((box) => box.x))
  return Math.max(...boxes.map((box) => box.x + box.width)) - x - width - left
}

/**
 * Lifts `part` and puts down the one that was up. A group and a pinned name are only marked, for the stylesheet.
 *
 * @param part - What is drawn for a part, a group or a pinned name. Without one nothing stays up.
 */
export function lift(map: HTMLElement, part?: Element | null) {
  for (const old of map.querySelectorAll('.relay-under')) old.remove()
  for (const old of map.querySelectorAll('[data-lifted]')) old.removeAttribute('data-lifted')
  if (!part) return
  part.setAttribute('data-lifted', '')
  const face = part.matches('[data-node]') && part.querySelector('.face')
  if (!face) return
  const by = slipOf(part, face) + reach
  const sheet = face.cloneNode(true) as Element
  // With these the sheet would follow the colors of the part.
  for (const name of ['data-fill', 'data-stroke', 'style']) sheet.removeAttribute(name)
  sheet.setAttribute('class', 'relay-under')
  const place = [part, face].map((item) => item.getAttribute('transform') ?? '')
  sheet.setAttribute('transform', `${place[0]} translate(${by} ${by}) ${place[1]}`)
  // Under the links, so the sheet covers neither a line nor its words.
  const link = part.parentElement!.querySelector(':scope > [data-route]')
  const above = link && link.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING ? link : part
  above.before(sheet)
}
