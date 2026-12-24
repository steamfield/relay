/** How a pie is drawn: its legend beside it, or below when there is no room. */
import type { Picture } from '../../contract.js'
import type { Arrange, Arrangement } from '../arrangement.js'

const pieWith = (size: number, options: Picture['options'] = {}): Arrangement => ({
  options,
  sizes: { pieSectionTextSize: size, pieLegendTextSize: size },
})
const legendBelow = { legendPosition: 'bottom' }

export const arrangePie: Arrange = ({ options }, mode) => {
  if (mode === 'phone') return [18, 20, 22].map((size) => pieWith(size, legendBelow))
  const asWritten = pieWith(17)
  return options.legendPosition ? [asWritten] : [asWritten, pieWith(17, legendBelow)]
}
