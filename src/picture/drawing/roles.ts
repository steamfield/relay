/** Finds the role for each of Mermaid's theme variables in one picture, where an author's color can take over. */
import { seriesOf, variablesOf } from '../kinds.js'
import type { Picture } from '../../contract.js'
import type { Role } from './elements.js'

/**
 * Returns the roles by the names in `kinds.ts`, such as `pie1` or `cScale3`.
 *
 * @throws If the type has no such variable, from the function it returns.
 */
export function rolesOf(picture: Picture): (variable: string) => Role {
  const all = variablesOf(picture.kind, seriesOf(picture.data))
  const authored = new Map(picture.own.map(({ name }, i) => [name, 'own' + i]))
  const given = new Map<string, Role>()
  const roles = new Map<string, Role>()
  for (const { name, fill } of all) {
    const own = authored.get(name)
    if (own && !given.has(fill)) given.set(fill, own)
  }
  for (const { name, fill, on } of all) {
    const behind = on && given.get(on)
    roles.set(name, authored.get(name) ?? (behind ? wordsOn(behind) : fill))
  }
  return name => {
    const role = roles.get(name)
    if (!role) throw new Error(`Unknown ${picture.kind} variable ${name}.`)
    return role
  }
}

/** The role for words on a fill: `on-fill1` for `fill1`, `on-own0` for `own0`. */
export function wordsOn(fill: Role): Role {
  return 'on-' + fill
}

/** The ground of a section with this fill: `ground1` for `fill1`, `ground-own0` for `own0`. */
export function groundOf(fill: Role): Role {
  return fill.startsWith('own') ? 'ground-' + fill : fill.replace('fill', 'ground')
}
