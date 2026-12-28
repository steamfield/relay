/** A theme that a team makes from one of ours. Only data. */
import type { Colors } from '../color/roles.js'
import type { Look } from './look.js'
import type { ThemeName } from './themes.js'

/** What is left out comes from the theme it's made from. So do the print and the paper, which can't be set. */
export interface OwnTheme {
  from: ThemeName
  corners?: Look['corners']
  line?: Look['line']
  links?: Look['links']
  font?: Look['font']
  /** These go over the colors of the theme it's made from. A `colors` option goes over both. */
  colors?: Colors
}

/** What every `theme` option takes: one of ours by its name, or your own. */
export type Theme = ThemeName | OwnTheme
