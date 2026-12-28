/** Blocks with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { checkCombinations, contrast } from './theme-mixes.mjs'

// Known strokes that fall below the visibility check. A new one or a fix to one of these fails the test.
checkTheme({ from: 'blocks', corners: 'soft', line: 'fine', links: 'track', font: 'system' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, parts shop, dark, wide, ask>ring: only (7[5-9]|8[0-4])% of a line can be seen \(stroke\)$/,
  ],
})
checkTheme({ from: 'blocks', line: 'heavy' }, { [contrast]: [linesOnAuthorsGround] })
checkCombinations('blocks')
