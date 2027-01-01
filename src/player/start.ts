/** Finds where a drawing starts, and scrolls a map that is wider than its column to it. */
import { scaleOf } from './scale.js'

type Links = readonly { to: string }[]

const boxesOf = (elements: Element[]) => elements.map((element) => element.getBoundingClientRect())

/** The parts nothing leads to, level with the highest of them. In a drawing that is one loop there are none. */
export function entrances(parts: SVGGElement[], links: Links) {
  const boxes = boxesOf(parts.filter((part) => !links.some((link) => link.to === part.dataset.node)))
  const top = Math.min(...boxes.map((box) => box.top))
  return boxes.filter((box) => box.top < top + 150)
}

/** The highest of the elements in sight, or nothing when all of them are hidden. */
export const highest = (elements: Element[]) =>
  boxesOf(elements).filter((box) => box.width).sort((a, b) => a.top - b.top).slice(0, 1)

/**
 * Scrolls a map each time its drawing begins to overflow, and otherwise leaves it where the reader put it.
 *
 * @param start - What to put in the middle of the map.
 */
export function openAtStart(map: HTMLElement, start: () => DOMRect[]) {
  let wasOverflowing = false
  return (overflowing: boolean) => {
    if (overflowing && !wasOverflowing) {
      const boxes = start()
      const left = Math.min(...boxes.map((box) => box.left))
      const right = Math.max(...boxes.map((box) => box.right))
      const middle = ((left + right) / 2 - map.getBoundingClientRect().left) / scaleOf(map)
      if (boxes.length) map.scrollLeft += middle - map.clientWidth / 2
    }
    wasOverflowing = overflowing
  }
}
