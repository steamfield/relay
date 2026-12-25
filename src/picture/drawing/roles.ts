/** Finds the role for each of Mermaid's theme variables in one picture, where an author's color can take over. */
import type { Picture } from '../../contract.js'
import type { Role } from './elements.js'

/** The roles where the variable fills, draws a line and has words on it. */
export interface VariableRoles {
  fill: Role
  stroke: Role
}

/**
 * Returns the roles by the names in `kinds.ts`, such as `pie1` or `cScale3`.
 *
 * @throws If the type has no such variable, from the function it returns.
 */
export function rolesOf(picture: Picture): (variable: string) => VariableRoles {
  throw new Error('not implemented: rolesOf ' + picture.kind)
}

/** The role for words on a fill: `on-fill1` for `fill1`, `on-own0` for `own0`. */
export function wordsOn(fill: Role): Role {
  throw new Error('not implemented: wordsOn ' + fill)
}

/** The ground of a section with this fill: `ground1` for `fill1`, `ground-own0` for `own0`. */
export function groundOf(fill: Role): Role {
  throw new Error('not implemented: groundOf ' + fill)
}
