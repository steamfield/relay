/**
 * Loads what draws a diagram that has a look. A page without one downloads none of it, and not this file either,
 * so another theme adds nothing to what every page loads.
 */
import type { Prints } from '../render/look.js'
import type { Print } from '../render/print.js'
import { offset } from '../render/prints/offset.js'
import type { PrintName } from '../theme/look.js'

/** How to load each print. Relay's own is in every page, for a site that changes only its corners or its lines. */
const printLoaders: Record<PrintName, () => Promise<Print>> = {
  offset: async () => offset,
  halftone: async () => (await import('../render/prints/halftone.js')).halftone,
  inline: async () => (await import('../render/prints/inline.js')).inline,
  outline: async () => (await import('../render/prints/outline.js')).outline,
  side: async () => (await import('../render/prints/side.js')).side,
}

/**
 * Loads one print and the numbers every look needs, and adds them to what the page can draw. The browser keeps
 * a file it has, so another call downloads nothing.
 *
 * @throws {Error} When either doesn't load. Then the page has neither, and a later call tries again.
 */
export async function loadPrint(name: PrintName, prints: Prints) {
  const [print, { sizes }] = await Promise.all([printLoaders[name](), import('../render/prints/sizes.js')])
  prints.sizes = sizes
  prints.print[name] = print
}
