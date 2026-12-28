/** Lets a reader drag along the links between the step buttons to move through the story. */
import type { Story } from '../../contract.js'

/**
 * Seeks to the moment under the pointer while it drags along a link.
 *
 * @param links - The link that leads into each step, in the order of the steps.
 */
export function drag(
  host: HTMLElement,
  links: HTMLElement[],
  story: Story,
  seek: (time: number) => void,
  signal: AbortSignal,
) {
  /** The time under a pointer: along a link, or the outcome of the step it has reached. */
  function timeAt(x: number, y: number) {
    const row = links
      .map((link, index) => ({ index, box: link.getBoundingClientRect() }))
      .filter(({ box }) => box.width)
      .sort((a, b) => Math.abs(y - a.box.top - a.box.height / 2) - Math.abs(y - b.box.top - b.box.height / 2))
    const line = row.filter(({ box }) => Math.abs(box.top - row[0].box.top) < 2).sort((a, b) => a.index - b.index)
    const { index, box } = line.findLast(({ box }) => x >= box.left) ?? line[0]
    const { start, settleAt } = story.steps[index]
    return start + Math.max(0, Math.min(1, (x - box.left) / box.width)) * (settleAt - start)
  }

  let dragging: number | undefined
  const move = (event: PointerEvent) => {
    if (event.pointerId === dragging) seek(timeAt(event.clientX, event.clientY))
  }
  const release = (event: PointerEvent) => {
    if (event.pointerId === dragging) dragging = undefined
  }
  host.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button || !(event.target as Element).closest('.relay-link')) return
      dragging = event.pointerId
      // A touch drag ends without a click, so say that the reader has taken hold of the story.
      host.dispatchEvent(new CustomEvent('relay-seek', { bubbles: true }))
      host.setPointerCapture(event.pointerId)
      move(event)
    },
    { signal },
  )
  host.addEventListener('pointermove', move, { signal })
  host.addEventListener('pointerup', release, { signal })
  host.addEventListener('pointercancel', release, { signal })
}
