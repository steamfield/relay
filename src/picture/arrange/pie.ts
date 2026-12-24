/** How a pie is drawn: its legend beside it, or below when there is no room. */
import type { Picture } from '../../contract.js'
import type { Arrange, Arrangement } from '../arrangement.js'
import { withRoomForWords } from './pie-words.js'

const legendBelow = { legendPosition: 'bottom' }

export const arrangePie: Arrange = ({ options, own }, mode) => {
  const pieWith = (size: number, chosen: Picture['options'] = {}): Arrangement => ({
    options: chosen,
    sizes: { pieSectionTextSize: size, pieLegendTextSize: size },
    refine: (svg) => withRoomForWords(svg, own.length),
  })
  if (mode === 'phone') return [18, 20, 22].map((size) => pieWith(size, legendBelow))
  const asWritten = pieWith(17)
  return options.legendPosition ? [asWritten] : [asWritten, pieWith(17, legendBelow)]
}
