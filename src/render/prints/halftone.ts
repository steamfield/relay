/** Press's print: a job's color as dots under heavy lines. It draws only outlines and flat faces until the dots are written. */
import { fill, stroke } from '../plates.js'
import type { Print } from '../print.js'

export const halftone: Print = {
  draw({ tag, geometry, color, face, line }) {
    const ground = face ?? color
    return `<${tag} class="face" ${ground ? fill(ground) : 'fill="none"'} ${stroke(line.color)} stroke-width="${line.weight ?? 1}" ${geometry}/>`
  },
  layer: ({ write }) => write(),
  reach: (by) => by,
  frame: () => ({}),
}
