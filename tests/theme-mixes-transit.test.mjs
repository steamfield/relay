/** Transit with choices a team changed. */
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { checkCombinations, contrast } from './theme-mixes.mjs'

// Known strokes that fall below the visibility check. A new one or a fix to one of these fails the test.
checkTheme({ from: 'transit', corners: 'square', line: 'regular', links: 'fine', font: 'bitter' }, {
  [contrast]: [
    linesOnAuthorsGround,
    /, blocks, dark, (wide|compact), files>jobs: only 7\d% of a line can be seen \(stroke\)$/,
  ],
})
checkCombinations('transit')
