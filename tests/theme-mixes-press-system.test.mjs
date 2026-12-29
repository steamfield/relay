/** Press with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { contrast } from './theme-mixes.mjs'

checkTheme({ from: 'press', corners: 'soft', line: 'fine', links: 'fine', font: 'system' },
  { [contrast]: [linesOnAuthorsGround] })
