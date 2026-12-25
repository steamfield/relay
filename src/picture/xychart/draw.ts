/** Draws the resolved XY chart in its own column. */
import type { DrawPicture } from '../drawing/contract.js'
import { drawingOf } from '../drawing/elements.js'
import { wordsWidth } from '../drawing/measure.js'
import { rolesOf } from '../drawing/roles.js'
import { barsOf } from './bars.js'
import { linesOf } from './lines.js'
import { lying } from './lying.js'
import { printChart } from './markup.js'
import { scales } from './scale.js'
import { standing } from './standing.js'
import { captions } from './values.js'

/**
 * Draws the bars, lines, axes and series key.
 * @throws For another type or a range without a finite step.
 */
export const drawXyChart: DrawPicture = (picture, column) => {
  const { data, options } = picture
  if (data.kind !== 'xychart') throw new Error('Expected an XY chart.')
  const phone = column.mode === 'phone'
  const preferred = Number(options.width ?? (phone ? 328 : 720))
  const width = Math.min(column.width, preferred)
  const height = Math.max(160, Number(options.height ?? (phone ? 300 : 340)) * width / preferred)
  const s = scales(data)
  const plot = (data.isLying ? lying : standing)(data, s, width, height - (data.series.length > 1 ? 38 : 0))
  const bars = barsOf(data, s, plot)
  const lines = linesOf(data, s, plot)
  const labels = captions(bars, lines, plot, s, options, !!data.isLying)
  const outer = Math.max(plot.outerWidth, ...plot.labels.filter(l => l.anchor === 'start')
    .map(l => l.x + wordsWidth(l.lines[0], 14, 600) + 4))
  const printed = printChart(data, plot, s, rolesOf(picture), bars, lines, labels, outer)
  return drawingOf(outer, printed.height, printed.body)
}
