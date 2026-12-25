/** Fits the names of a sequence to a drawing that shows no states in them. */
import type { Box, Diagram, Geometry } from '../contract.js'
import { statusLine } from '../outline.js'
import type { Frame } from '../story/index.js'
import { momentOf } from '../story/moment.js'

/** Takes the empty line for a state out of each name. The messages stay where they are in every other step. */
function withoutStates(view: Diagram, geometry: Geometry): Geometry {
  const { boxes, groups, sequence } = geometry
  const reports = new Set(view.nodes.filter((node) => node.status).map((node) => node.id))
  const top = Math.min(...boxes.map((box) => box.y))
  const fitted = new Map(boxes.map((box): [string, Box] => {
    if (!reports.has(box.id)) return [box.id, box]
    // The message that creates a participant points at the middle of its name.
    const y = box.y > top ? box.y + statusLine / 2 : box.y
    return [box.id, { ...box, y, h: box.h - statusLine }]
  }))
  const tallest = (rows: Box[]) => Math.max(...rows.map((box) => box.h))
  return {
    ...geometry,
    boxes: [...fitted.values()],
    groups: groups.map((group) => {
      const { nodes } = view.groups.find(({ id }) => id === group.id)!
      const members = boxes.filter((box) => nodes.includes(box.id))
      return { ...group, h: group.h - tallest(members) + tallest(members.map((box) => fitted.get(box.id)!)) }
    }),
    sequence: {
      ...sequence!,
      lines: sequence!.lines.map((line) => {
        const { y, h } = fitted.get(line.part)!
        return { ...line, top: y + h }
      }),
    },
  }
}

/**
 * Returns the view as a still of the whole conversation shows it. A step keeps the room for its states, and so
 * does a figure on a page, where nothing may move when it plays. Small names never have that room.
 */
export function stillNames(view: Diagram, frame: Frame): Diagram {
  if (view.type !== 'sequence' || view.layouts.wide.sequence!.names || momentOf(view, frame)) return view
  return { ...view, layouts: { ...view.layouts, wide: withoutStates(view, view.layouts.wide) } }
}
