/** Makes the classes of a phone's column narrower, when the links beside them would make a small screen scroll. */
import type { Box, Geometry, Part } from '../contract.js'
import { LayoutError } from './error.js'
import { tableWidth } from './rows.js'
import { footerWidth } from './type.mjs'

/** The narrowest a class gets: a link that runs down still leaves near its middle. */
const narrowest = 160

/** What a box says and how its lines break. Lines of a note can break elsewhere, as long as its words stay whole. */
const wording = ({ lines, subtitle, sections }: Box, isNote: boolean) =>
  JSON.stringify(isNote ? lines.join(' ') : [lines, subtitle, sections])

/**
 * Draws a column that is too wide again, with its classes narrower by just what it lacks. Everything beside them
 * moves to the left with them.
 *
 * @param draw - Draws the column with classes of a given width.
 * @returns Nothing when that doesn't make it fit, or when a name or a row would break where it didn't before.
 */
export function inNarrowerClasses(
  nodes: Part[],
  usual: Geometry,
  width: number,
  draw: (width: number) => Geometry,
): Geometry | undefined {
  const narrower = tableWidth - (usual.width - width)
  if (narrower < Math.max(narrowest, ...nodes.map(footerWidth))) return
  const notes = new Set(nodes.filter(({ shape }) => shape === 'note').map(({ id }) => id))
  const wordings = ({ boxes }: Geometry) => new Map(boxes.map((box) => [box.id, wording(box, notes.has(box.id))]))
  try {
    const drawing = draw(narrower)
    const [before, after] = [wordings(usual), wordings(drawing)]
    const readsTheSame = [...before].every(([id, words]) => after.get(id) === words)
    return drawing.width <= width && readsTheSame ? drawing : undefined
  } catch (error) {
    if (!(error instanceof LayoutError)) throw error
  }
}
