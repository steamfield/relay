/** Joins the notes of a state or class diagram to what they belong to. */
import type { Box, Part } from '../contract.js'
import type { DrawnLook } from './look.js'
import { stroke, type Color } from './plates.js'
import { dotted } from './routes.js'

/** Where a line between two stretches of one axis starts and stops: level in what they share, or edge to edge. */
function across(from: number, fromSize: number, to: number, toSize: number) {
  const start = Math.max(from, to)
  const end = Math.min(from + fromSize, to + toSize)
  if (start < end) return [(start + end) / 2, (start + end) / 2]
  return from < to ? [end, start] : [start, end]
}

const faces = (a: Box, b: Box) =>
  (a.x < b.x + b.w && b.x < a.x + a.w) || (a.y < b.y + b.h && b.y < a.y + a.h)

/**
 * Draws a dotted line from each note to its state or class. A note that was stacked out of line with it is joined
 * to the note before it. A note on a composite state is inside it and needs no line.
 */
export function noteLines(nodes: Part[], boxes: Map<string, Box>, color: Color, look: DrawnLook): string {
  const joined = new Map<string, Box[]>()
  let markup = ''
  for (const { id, attached } of nodes) {
    const owner = attached !== undefined && boxes.get(attached)
    if (!owner) continue
    const note = boxes.get(id)!
    const earlier = joined.get(attached) ?? []
    const target = [owner, ...earlier.toReversed()].find((box) => faces(note, box)) ?? owner
    const [x, toX] = across(note.x, note.w, target.x, target.w)
    const [y, toY] = across(note.y, note.h, target.y, target.h)
    markup += `<path d="M${x} ${y}L${toX} ${toY}"/>`
    joined.set(attached, [...earlier, note])
  }
  const line = `${stroke(color)} stroke-width="${look.link.rest}" ${dotted(look.link.rest)}`
  return markup && `<g fill="none" ${line}>${markup}</g>`
}
