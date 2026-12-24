/** Checks what a picture says before Mermaid or a page gets it. Layout and the payload share these rules. */
import type { Picture } from '../contract.js'
import type { Rule } from '../payload/check.js'

/**
 * Reads a picture and refuses a kind Relay doesn't draw, front matter or a directive in its source, an option or
 * a color that isn't in `kinds.ts`, and anything over its limit.
 */
export const pictureRule: Rule<Picture> = (raw, at) => {
  throw new Error('not implemented')
}

/** @throws {LayoutError} If `pictureRule` refuses the picture. */
export function checkPicture(picture: Picture): void {
  throw new Error('not implemented')
}
