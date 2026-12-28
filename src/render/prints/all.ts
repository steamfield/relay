/** Every print, for code that draws outside a reader's page. A page loads only the ones it has. */
import type { Prints } from '../look.js'
import { halftone } from './halftone.js'
import { offset } from './offset.js'
import { sizes } from './sizes.js'

export const allPrints: Prints = { sizes, print: { offset, halftone } }
