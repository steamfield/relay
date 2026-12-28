/** Press with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { checkCombinations, contrast } from './theme-mixes.mjs'

checkTheme({ from: 'press', corners: 'small', line: 'regular', links: 'track', font: 'rubik' },
  { [contrast]: [linesOnAuthorsGround] })
checkTheme({ from: 'press', corners: 'soft', line: 'fine', links: 'fine', font: 'system' },
  { [contrast]: [linesOnAuthorsGround] })
checkCombinations('press')
