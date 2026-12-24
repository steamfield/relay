/** Reads the settings an author gave a picture. Mermaid never sees them, only what Relay takes from them. */
import type { OwnColor, Picture, PictureKind } from '../../contract.js'
import type { Notice } from '../notices.js'
import type { Locate } from './parse.js'

/** What Relay takes from the front matter and the directives. */
export interface Settings {
  /** The title in the front matter, or an empty string. */
  title: string
  options: Picture['options']
  /** In the order of `pictureTypes[kind].variables`, with places in the source. */
  own: OwnColor[]
  warnings: Notice[]
}

/**
 * Reads them in Mermaid's order, where a directive wins over the front matter and the last one wins.
 *
 * @throws An error with a `diagnostic` at a title Relay can't show, or a directive that is never closed.
 */
export function readSettings(kind: PictureKind, source: string, locate: Locate): Settings {
  throw new Error('not implemented')
}
