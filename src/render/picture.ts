/** Draws a picture inside Relay's own SVG. It writes fresh markup, and never copies any from the scene. */
import type { PicturePaint } from '../picture/paint.js'
import type { Marked } from '../picture/svg.js'
import type { Draw } from './drawing.js'
import type { Plates } from './plates.js'

/**
 * Writes the shapes and words of a checked drawing, with the colors of one mode and the names a page follows.
 *
 * @param width - How wide it's shown. The height follows from the drawing's own proportions.
 */
export function inlined(drawing: Marked, width: number, colors: PicturePaint['colors'], plates: Plates): string {
  throw new Error('not implemented')
}

/** Draws the picture as the face of its one part, so a page opens it and moves the camera as for any other. */
export const pictures: Draw = () => {
  throw new Error('not implemented')
}
