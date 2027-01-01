/**
 * How much larger `element` is on screen than in its own CSS pixels, when a host zooms or scales it. Boxes are
 * measured on screen, and sizes, places and scrolling are set in the element's own pixels.
 */
export const scaleOf = (element: HTMLElement) =>
  element.getBoundingClientRect().width / element.offsetWidth || 1
