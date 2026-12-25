/** Places a mindmap as a tree, with its branches on one side of the middle or on both. */
import type { Place, Topic } from './tree.js'

interface Row {
  topic: Topic
  center: number
  children: Row[]
}

// Stack whole subtrees so a tall, wrapped parent clears the next family too.
function stack(topics: Topic[], gap: number) {
  let bottom = 0
  const rows: Row[] = topics.map(topic => {
    const family = stack(topic.children, 12)
    const center = bottom + Math.max(topic.height / 2, -family.top)
    bottom = center + Math.max(topic.height / 2, family.bottom) + gap
    return { topic, center, children: family.rows }
  })
  const middle = rows.length ? (rows[0].center + rows[rows.length - 1].center) / 2 : 0
  for (const row of rows) row.center -= middle
  return { rows, top: -middle, bottom: rows.length ? bottom - gap - middle : 0 }
}

function side(branches: Topic[]) {
  const widths: number[] = []
  function measure({ depth, width, children }: Topic) {
    widths[depth - 1] = Math.max(widths[depth - 1] ?? 0, width)
    children.forEach(measure)
  }
  branches.forEach(measure)
  const width = widths.reduce((sum, span) => sum + span + 40, 0)
  return { ...stack(branches, 28), widths, width }
}

function placeSide(places: Place[], layout: ReturnType<typeof side>, direction: number) {
  function visit(rows: Row[], start: number, parentEdge: number, parentY: number) {
    for (const { topic, center, children } of rows) {
      const { width, height, depth } = topic
      const mid = parentY + center
      const x = direction > 0 ? start : start - width
      const turn = start - direction * 20
      places.push({
        topic, x, y: mid - height / 2, width, height,
        link: [[parentEdge, parentY], [turn, parentY], [turn, mid], [start, mid]],
      })
      visit(children, start + direction * (layout.widths[depth - 1] + 40), start + direction * width, mid)
    }
  }
  const root = places[0]
  const edge = direction > 0 ? root.x + root.width : root.x
  visit(layout.rows, edge + direction * 40, edge, root.y + root.height / 2)
}

/** Centers each side on the middle topic, splitting the branches after the given count. */
export function sides(topic: Topic, count: number) {
  const right = side(topic.children.slice(0, count))
  const left = side(topic.children.slice(count))
  const { width, height } = topic
  const center = 4 + Math.max(height / 2, -left.top, -right.top)
  const x = left.width + 4
  const places: Place[] = [{ topic, x, y: center - height / 2, width, height, link: [] }]
  placeSide(places, right, 1)
  placeSide(places, left, -1)
  return {
    places, width: x + width + right.width + 9,
    height: center + Math.max(height / 2, left.bottom, right.bottom) + 9,
  }
}
