/** What an XY chart says: a table with a column for each series. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'

export function xyChartWords(_data: Extract<PictureData, { kind: 'xychart' }>): PictureWords {
  throw new Error('not implemented')
}
