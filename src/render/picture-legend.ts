/** The legend under an XY chart, which says what each bar and line is. */
import type { Picture } from '../contract.js'
import type { Draw } from './drawing.js'
import type { ColorOf } from './picture.js'
import type { Plates } from './plates.js'

/**
 * Returns what draws the legend of a chart with two series or more. `drawing.ts` calls it with the place it has.
 *
 * @param colorOf - The same colors as the drawing's, so an author's color that had to change is the same in both.
 */
export function seriesLegend(_picture: Picture, _colorOf: ColorOf, _plates: Plates): NonNullable<ReturnType<Draw>['legend']> {
  throw new Error('not implemented')
}
