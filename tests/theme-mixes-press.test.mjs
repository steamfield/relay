/** Press with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { contrast } from './theme-mixes.mjs'

checkTheme({ from: 'press', corners: 'small', line: 'regular', links: 'track', font: 'rubik' },
  { [contrast]: [linesOnAuthorsGround] })
