/** Blocks with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { contrast } from './theme-mixes.mjs'

checkTheme({ from: 'blocks', line: 'heavy' }, { [contrast]: [linesOnAuthorsGround] })
