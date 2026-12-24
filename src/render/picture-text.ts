/** Says in words what a picture shows, as a table or a list for everyone and in sentences for a screen reader. */
import type { View } from '../contract.js'

/** All three are made from `picture.data`. */
export interface PictureWords {
  /** The line that opens it: "See the numbers" or "See it as a list". */
  label: string
  /** The table or the list, escaped. */
  html: string
  spoken: string
}

/** Returns the words of a view that has a `picture`. */
export function pictureWords(view: View): PictureWords {
  throw new Error('not implemented')
}
