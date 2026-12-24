/** What the bars and lines of an XY chart are called, the same in its table, its legend and its warnings. */
import type { PictureData } from '../contract.js'

const kindNames = { bar: 'Bars', line: 'Line' }

/** Names every series. One without a name has the y axis's title when it's alone, else "Bars 1" or "Line 1". */
export function seriesNames({ y, series }: Extract<PictureData, { kind: 'xychart' }>): string[] {
  const counts = { bar: 0, line: 0 }
  const alone = series.length === 1 ? y.title : ''
  return series.map(({ type, name }) => {
    const numbered = kindNames[type] + ' ' + ++counts[type]
    return name || alone || numbered
  })
}
