/** Works out the color of each role in a picture, for both modes of a palette at once. */
import type { Picture, Shade } from '../contract.js'
import type { Palette, Token } from '../render/ink.js'

export interface PicturePaint {
  /**
   * By the name of the role, as in `fill1`, `on-fill1` and `own0`. A role that is one of the palette's colors is
   * its token, so it follows the page. Any other is worked out here, light and dark.
   */
  colors: ReadonlyMap<string, Token | Shade>
  /** The author's colors that had to change, by their place in `Picture.own`. */
  swaps: { own: number; mode: 'light' | 'dark' }[]
}

/** The drawing, an XY chart's legend and the warnings all use this, so they never disagree. */
export function picturePaint(picture: Picture, palette: Palette): PicturePaint {
  throw new Error('not implemented')
}
