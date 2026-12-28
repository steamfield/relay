/** Blueprint with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { checkCombinations, contrast } from './theme-mixes.mjs'

checkTheme({ from: 'blueprint', corners: 'soft', line: 'heavy', links: 'regular', font: 'bitter' },
  { [contrast]: [linesOnAuthorsGround] })
checkCombinations('blueprint')
