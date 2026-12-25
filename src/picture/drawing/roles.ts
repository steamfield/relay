/** Finds the role for each of Mermaid's theme variables in one picture, where an author's color can take over. */
import { seriesOf, variablesOf } from '../kinds.js'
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
  const all = variablesOf(picture.kind, seriesOf(picture.data))
  const authored = new Map(picture.own.map(({ name }, i) => [name, 'own' + i]))
  const given = new Map<string, Role>()
  const roles = new Map<string, VariableRoles>()
  for (const { name, from = name, use, fill } of all) {
    const own = use && authored.get(from)
    if (own && !given.has(fill)) given.set(fill, own)
  }
  for (const { name, from = name, use, fill, stroke = fill, words, on } of all) {
    const own = use && authored.get(from)
    const behind = on && given.get(on)
    if (own) {
      roles.set(name, { fill: words ? 'text-' + own : own, stroke: stroke === fill ? own : stroke })
    } else roles.set(name, {
      fill: behind ? wordsOn(behind) : fill,
      stroke: (/^line\d/.test(stroke) && given.get(stroke)) || stroke,
    })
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
