/** Reads the `theme` a host sets and puts its colors under the host's own. */
import type { HostColors } from '../color/author.js'
import { finish, type Colors } from '../color/roles.js'
import type { Diagnostic, Result } from '../contract.js'

/**
 * Returns what to draw with. It doesn't read the theme yet.
 *
 * @param theme - What the host passed, which can be anything.
 */
export function readTheme(theme: unknown, colors: Colors | undefined): Result<HostColors & { warnings: Diagnostic[] }> {
  return finish(colors ?? {})
}
