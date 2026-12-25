/** Places a mindmap as a list that steps in with each level. */
import type { Place, Topic } from './tree.js'

/** Steps in one level at a time, leaving a lane under each parent for links to its children. */
export function list(root: Topic) {
  const places: Place[] = []
  let bottom = 4
  let right = 0
  function visit(topic: Topic, parent?: Place) {
    const { depth, width, height } = topic
    const x = 4 + depth * 40
    const gap = depth === 1 ? (places.length === 1 ? 16 : 28) : 12
    const y = parent ? bottom + gap : bottom
    const mid = y + height / 2
    const place: Place = {
      topic, x, y, width, height,
      link: parent ? [[x - 20, parent.y + parent.height], [x - 20, mid], [x, mid]] : [],
    }
    places.push(place)
    right = Math.max(right, x + width)
    bottom = y + height
    for (const child of topic.children) visit(child, place)
  }
  visit(root)
  return { places, width: right + 9, height: bottom + 9 }
}
