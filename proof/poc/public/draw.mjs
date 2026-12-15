/** Mount a measured Relay scene once and project independent samples onto it. */
import {plates} from './plates.mjs'
import {responseAt} from './motion.mjs'
import {links} from './links.mjs'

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
  const {width, height} = view.geometry
  container.replaceChildren()
  const figure = append(container, 'svg', {
    class: 'relay', width, height, viewBox: `0 0 ${width} ${height}`, role: 'group'
  })
  if (view.title) figure.setAttribute('aria-label', view.title)
  if (view.summary) append(figure, 'desc', {}, view.summary)
  const paintFacts = plates(figure, append, view, open)
  const paintTransfers = links(figure, append, view)
  if (!view.story) {
    paintFacts(Object.fromEntries(view.nodes.map(node=>[node.id,{state:'idle',detail:''}])))
  }
  const steps=new Map(view.story?.steps.map(step=>[step.id,step]))
  return (frame, since) => {
    const response=responseAt(steps.get(frame.step),frame.t,since)
    paintFacts(frame.facts,response)
    paintTransfers(frame,response)
  }
}
