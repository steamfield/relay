/** Study-only plates built with semantic text and the full peer inventory. */
import { wire } from './routes.mjs'
const item = (parent, tag, label = '') => {
  const child = document.createElement(tag)
  child.textContent = label
  parent.append(child)
  return child
}

function plate(parent, node, names) {
  const part = item(parent, 'section')
  part.id = node.id
  part.className = 'plate'
  item(part, 'h3', node.label)
  if (node.subtitle) item(part, 'small', node.subtitle)
  const state = item(part, 'b')
  const detail = item(part, 'span')
  const lock = node.resource && item(part, 'strong')
  const rows = node.rows.map((id) => {
    const row = item(part, 'div', names[id])
    const value = item(row, 'b')
    return (facts) => {
      row.dataset.state = value.textContent = facts[id].state
    }
  })
  let previous
  return (facts) => {
    const fact = facts[node.id]
    if (fact !== previous) {
      state.textContent = fact.state
      part.dataset.state = fact.state
      detail.textContent = fact.detail
      if (lock) lock.textContent = fact.owner ? 'Held by ' + names[fact.owner] : 'Free'
      previous = fact
    }
    for (const update of rows) update(facts)
  }
}

/** Keep the HTML grid and its measured SVG in one coordinate system across reflow. */
export function figure(map, story, names) {
  map.className = story.name
  const groups = new Map(
    story.groups.map((group) => {
      const section = item(map, 'section')
      section.className = 'group'
      item(section, 'h2', group.label)
      return [group.id, section]
    }),
  )
  const plates = story.nodes.map((node) => plate(groups.get(node.group) ?? map, node, names))
  const links = item(map, 'ul')
  links.className = 'network'
  links.setAttribute('aria-label', 'Connections')
  for (const { from, to, label } of story.edges)
    item(links, 'li', names[from] + (label ? ' · ' + label : '') + ' → ' + names[to])
  const nodes = Object.fromEntries(story.nodes.map(({ id }) => [id, document.getElementById(id)]))
  let routes, frame, last
  function reflow() {
    routes = wire(map, story, nodes)
    if (frame) routes(frame)
  }
  new ResizeObserver(reflow).observe(map)
  reflow()
  return (next) => {
    frame = next
    const key = frame.step + '/' + frame.outcomes.length
    if (key !== last) for (const paint of plates) paint(frame.facts)
    last = key
    routes(frame)
  }
}
