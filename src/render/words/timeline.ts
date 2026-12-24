/** What a timeline says: its periods under their sections, each with its events. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'

export function timelineWords(_data: Extract<PictureData, { kind: 'timeline' }>): PictureWords {
  throw new Error('not implemented')
}
