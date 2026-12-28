import type { Story } from '../../contract.js'

/**
 * Join the step buttons into a small diagram of the story. A link leads into each step, and a message
 * travels along it while the step plays. Dragging a link moves through that part of the story, once that code has
 * arrived. Returns the function that draws a moment.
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

  // A file of its own, because the first download has no room for it. Without it the buttons and the keyboard still work.
  import('./drag.js').then(({ drag }) => drag(host, links, story, seek, signal), () => {})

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
