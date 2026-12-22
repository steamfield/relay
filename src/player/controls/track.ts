import type { Story } from '../../contract.js'

/**
 * Join the step buttons into a small diagram of the story. A link leads into each step, and a message
 * travels along it while the step plays. Dragging a link moves through that part of the story.
 * Returns the function that draws a moment.
 */
export function track(host: HTMLElement, story: Story, seek: (time: number) => void, signal: AbortSignal) {
  const stops = Array.from(host.querySelectorAll<HTMLElement>('.relay-stop'))
  const links = stops.map((stop) => {
    const link = document.createElement('span')
    link.className = 'relay-link'
    link.setAttribute('aria-hidden', 'true')
    // Keep each link on the same line as the step it leads to.
    const hop = document.createElement('div')
    hop.className = 'relay-hop'
    stop.replaceWith(hop)
    hop.append(link, stop)
    return link
  })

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

  return (time: number) => {
    for (const [index, { start, settleAt }] of story.steps.entries()) {
      const progress = Math.max(0, Math.min(1, (time - start) / Math.max(1, settleAt - start)))
      const link = links[index]
      const value = progress.toFixed(4)
      if (link.dataset.progress === value) continue
      link.dataset.progress = value
      link.style.setProperty('--progress', value)
      link.toggleAttribute('data-moving', progress > 0 && progress < 1)
      stops[index].toggleAttribute('data-reached', progress === 1)
    }
  }
}
