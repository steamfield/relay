/** What a mindmap says: its topics as nested lists. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'

export function mindmapWords(_data: Extract<PictureData, { kind: 'mindmap' }>): PictureWords {
  throw new Error('not implemented')
}
