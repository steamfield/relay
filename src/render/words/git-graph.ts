/** What a Git graph says: its commits in order, in words. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'

export function gitGraphWords(_data: Extract<PictureData, { kind: 'gitGraph' }>): PictureWords {
  throw new Error('not implemented')
}
