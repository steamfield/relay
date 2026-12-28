/** Relay's own look with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { checkCombinations, contrast } from './theme-mixes.mjs'

checkTheme({ from: 'switchboard', font: 'rubik' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, dark, .*: only (2[05]|3\d|4[0-5])% of a line can be seen \(border\)$/,
    /, colors\.md, dark, .*, (payments|stock): only 5\d% of a line can be seen \(stroke\)$/,
    /, pie, dark, .*, picture: only \d+% of a line can be seen \(stroke\)$/,
  ],
})
checkCombinations('switchboard')
