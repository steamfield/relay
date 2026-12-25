/** Places the categories down the left side and the amounts along the bottom. */
import { measured, span, title, titleLines, type Label, type Plot } from './names.js'
import type { Chart, Scales } from './scale.js'

/** The part of the column that names can take, so bars keep room for their lengths to be compared. */
const nameShare = 0.4

/** Fits a horizontal plot to the column, allowing a row for every category. */
export function lying({ x, y }: Chart, s: Scales, width: number, height: number): Plot {
  const names = measured(s.labels, width * nameShare)
  const ticks = measured(s.axis.labels)
  const widest = Math.max(...ticks.map(t => t.width))
  const left = Math.max(42, widest / 2 + 6, ...names.map(n => n.width + 16))
  const margin = Math.max(42, widest / 2 + 6)
  const right = left + Math.max(120, span(s.axis.labels, widest + 10), width - left - margin)
  const across = titleLines(x.title, width - 4)
  const amount = titleLines(y.title, width - left)
  const top = 10 + across.extra + amount.extra + (x.title ? 26 : 0) + (y.title ? 26 : 0)
  const row = Math.max(30, s.bars * 16, ...names.map(n => n.extra + 24))
  const step = Math.max(row, (height - top - 40) / s.count, span(names, row) / Math.max(1, s.count - 1))
  const bottom = top + s.count * step
  const category = (at: number) => top + step * (0.5 + at * (s.count - 1))
  const value = (at: number) => left + at * (right - left)
  const labels: Label[] = names.map(({ lines, at, extra }) => ({
    lines, x: left - 12, y: category(at) + 5 - extra / 2, anchor: 'end', variable: 'xAxisLabelColor',
  }))
  for (const { lines, at } of ticks)
    labels.push({ lines, x: value(at), y: bottom + 25, anchor: 'middle', variable: 'yAxisLabelColor' })
  if (x.title) labels.push(title(across.lines, 4, 20, 'x'))
  if (y.title) labels.push(title(amount.lines, left, top - 14 - amount.extra, 'y'))
  return { outerWidth: right + margin, outerHeight: bottom + 40,
    x: left, y: top, width: right - left, height: bottom - top, step, labels, category, value }
}
