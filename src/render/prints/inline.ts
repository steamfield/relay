/** Blueprint's print: a second line in the job’s color inside the outline. It draws only outlines and flat faces until its lane writes it. */
import { fill, stroke } from '../plates.js'
import type { Print } from '../print.js'

export const inline: Print = {
  draw({ tag, geometry, color, face, line }) {
    const ground = face ?? color
    return `<${tag} class="face" ${ground ? fill(ground) : 'fill="none"'} ${stroke(line.color)} stroke-width="${line.weight ?? 1}" ${geometry}/>`
  },
  layer: ({ write }) => write(),
  reach: () => 0,
  frame: () => ({}),
}
