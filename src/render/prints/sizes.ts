/** The numbers of every choice a theme has. A page with Relay's own look never loads them. */
import { fit } from '../link-room.js'
import { grid } from '../paper.js'
import { onPrint } from '../print-ink.js'
import type { Sizes } from '../look.js'

export const sizes: Sizes = {
  onPrint,
  fit,
  grid,
  corners: {
    square: { part: 0, area: 0, sample: 0, row: 0 },
    small: { part: 4, area: 7, sample: 3, row: 2 },
    soft: { part: 8, area: 18, sample: 6, row: 4 },
  },
  line: {
    fine: { rest: 1, current: 1.5, opens: 1.8, held: 2.2, critical: 2.8 },
    regular: { rest: 1.25, current: 1.75, opens: 2, held: 2.3, critical: 3 },
    heavy: { rest: 2.5, current: 3.1, opens: 3.6, held: 4.1, critical: 5, area: 1.5 },
  },
  links: {
    fine: { rest: 1.25, main: 1.7, active: 2.1, held: 2.6, turn: 10, head: 0.9 },
    regular: { rest: 1.5, main: 2, active: 2.5, held: 3, turn: 10, head: 1 },
    heavy: { rest: 2.25, main: 3, active: 3.75, held: 4.5, turn: 10, head: 1.35 },
    track: { rest: 3.2, main: 4.1, active: 5, held: 5.9, turn: 18, head: 1.5 },
  },
  font: {
    system: 'system-ui, sans-serif',
    bitter: "'Relay Bitter', system-ui, sans-serif",
    rubik: "'Relay Rubik', system-ui, sans-serif",
  },
}
