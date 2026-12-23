/** Works out a complete palette from the few colors a team sets. */
import type { Diagnostic, Result } from '../contract.js'
import type { Palette } from '../render/ink.js'

/** A color a team can set. The rest of the palette follows from these. */
export type Role =
  | 'paper'
  | 'ink'
  | 'line'
  | 'action'
  | 'store'
  | 'later'
  | 'gateway'
  | 'waiting'
  | 'done'
  | 'failed'
/** A team's colors, as CSS colors. Relay's own fill in whatever is left out. */
export interface Colors {
  light?: Partial<Record<Role, string>>
  dark?: Partial<Record<Role, string>>
}

/**
 * Returns every color a drawing needs, with a warning for each pair that's hard to read.
 * An unknown role or a color Relay can't use is an `E_INPUT` error that names both.
 */
export function finish(colors: Colors): Result<{ palette: Palette; warnings: Diagnostic[] }> {
  throw new Error('not implemented')
}
