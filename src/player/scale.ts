/**
 * How much larger `element` is on screen than in its own CSS pixels, when a host zooms or scales it. Boxes are
 * measured on screen, and sizes, places and scrolling are set in the element's own pixels.
 */
export const scaleOf = (element: HTMLElement) =>
  element.getBoundingClientRect().width / element.offsetWidth || 1

/** Turns what is measured on screen into the map's own pixels, counted from the corner of what it scrolls. */
export function measureIn(map: HTMLElement) {
  const scale = scaleOf(map)
  const { left, top } = map.getBoundingClientRect()
  const x = left / scale + map.clientLeft - map.scrollLeft
  const y = top / scale + map.clientTop - map.scrollTop
  return (box: DOMRect) => new DOMRect(box.x / scale - x, box.y / scale - y, box.width / scale, box.height / scale)
}

/** Lays an element over a box in the pixels of its map. */
export function layOver(element: HTMLElement, { x, y, width, height }: DOMRect) {
  Object.assign(element.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' })
}
