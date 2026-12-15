/** Mount a measured Relay scene once and project independent samples onto it. */
import { plates } from './plates.mjs'
import { responseAt } from './motion.mjs'
import { links } from './links.mjs'

function append(parent, tag, attributes = {}, text) {
  const element = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  if (text !== undefined) element.textContent = text
  parent.append(element)
  return element
}

/**
 * Replace the drawing, preserving the mounted plates during playback.
 * @returns A synchronous painter for frames sampled in any order.
 */
export function draw(container, view, open) {
  const { width, height } = view.geometry
  container.replaceChildren()
  const figure = append(container, 'svg', {
    class: 'relay',
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: 'group',
  })
  if (view.title) figure.setAttribute('aria-label', view.title)
  if (view.summary) append(figure, 'desc', {}, view.summary)
  for (const box of view.geometry.groups ?? []) {
    const group = view.groups.find((g) => g.id === box.id)
    const parent = append(figure, 'g', { 'data-group': box.id })
    append(parent, 'rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 7, class: 'enclosure' })
    const title = append(
      parent,
      'text',
      { x: box.headingX ?? box.x + 12, y: box.headingY ?? box.y + 19, class: 'group-name' },
      group.label,
    )
    if (group.inside) {
      parent.setAttribute('role', 'button')
      parent.setAttribute('tabindex', '0')
      parent.setAttribute('aria-label', 'Open ' + group.label + ', ' + group.inside + ' inside')
      title.classList.add('inside')
      parent.onclick = () => open(group.id)
      parent.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          open(group.id)
        }
      }
    }
  }
  const paintFacts = plates(figure, append, view, open)
  const paintTransfers = links(figure, append, view)
  if (!view.story) {
    paintFacts(Object.fromEntries(view.nodes.map((node) => [node.id, { state: 'idle', detail: '' }])))
  }
  const steps = new Map(view.story?.steps.map((step) => [step.id, step]))
  return (frame, since, accent) => {
    const response = responseAt(steps.get(frame.step), frame.t + (accent ?? 0), since)
    paintFacts(frame.facts, response)
    paintTransfers(frame, response)
  }
}
