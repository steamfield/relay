/** Works out the colors a theme needs beside the ones in the palette, in both modes at once. */
import type { Token } from '../../color/ink.js'
import { mix } from '../../color/value.js'
import type { Shade } from '../../contract.js'
import type { Color } from '../plates.js'
import type { Ground } from '../print.js'

/** A color in both modes. Only one of the palette's comes without its pair. */
export function inBoth({ shade, token }: Color, { palette }: Ground): Shade {
  return shade ?? { light: palette.light[token as Token], dark: palette.dark[token as Token] }
}

/**
 * Mixes a color with one of the palette's. Each mode mixes its own two, so the result fits a page that changes
 * mode without drawing again.
 *
 * @param share - How much of `color` is left, from 0 to 1.
 */
export function mixed(color: Color, behind: Token, share: number, on: Ground): Color {
  const { light, dark } = inBoth(color, on)
  const { palette, mode } = on
  const shade = {
    light: mix(palette.light[behind], light, share),
    dark: mix(palette.dark[behind], dark, share),
  }
  return { token: 'shade', mode, value: shade[mode], shade }
}
