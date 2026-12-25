/** Places categories along the bottom, turning crowded names around their ends. */
import { measured, span, title, titleLines, type Label, type Plot } from './names.js'
import type { Chart, Scales } from './scale.js'

/** Fits a standing plot to the column without shortening bars for turned names. */
export function standing({ x, y }: Chart, s: Scales, width: number, height: number): Plot {
  const ticks = measured(s.axis.labels)
  const names = measured(s.labels)
  const margin = 16 + Math.max(...ticks.map(t => t.width))
  const extra = Math.max(0, ...names.map(n => n.extra))
  const widest = Math.max(0, ...names.map(n => n.width))
  const minimum = Math.max(28, s.bars * 16, (extra + 19) * Math.SQRT2)
  const turn = Math.max(widest + 6, span(names, widest + 6) + widest) > width - margin - 12
  const reach = turn ? (widest + extra) / Math.SQRT2 + 10 : widest / 2 + 3
  const left = Math.max(margin, reach - minimum / 2 + 4)
  const step = Math.max(minimum, (width - left - 12) / s.count,
    span(names, turn ? minimum : widest + 6) / Math.max(1, s.count - 1))
  const right = left + s.count * step
  const across = titleLines(x.title, width - left)
  const amount = titleLines(y.title, width - 4)
  const top = y.title ? 52 + amount.extra : 30
  const pad = s.negative ? 24 : 0
  const bottom = top + Math.max(80, height - top - 40 - pad - (x.title ? 24 : 0), span(s.axis.labels, 22))
  const category = (at: number) => left + step * (0.5 + at * (s.count - 1))
  const value = (at: number) => bottom - at * (bottom - top)
  const labels: Label[] = ticks.map(({ lines, at }) => ({
    lines, x: left - 12, y: value(at) + 5, anchor: 'end', variable: 'yAxisLabelColor',
  }))
  for (const { lines, at, extra } of names) {
    const cx = category(at)
    if (turn) lines.forEach((line, i) => {
      const offset = (i * 17 - extra / 2) / Math.SQRT2
      labels.push({ lines: [line], x: cx + 3 + offset, y: bottom + pad + 20 + offset + extra / 2,
        anchor: 'end', turn: -45, variable: 'xAxisLabelColor' })
    })
    else labels.push({ lines, x: cx, y: bottom + pad + 25, anchor: 'middle', variable: 'xAxisLabelColor' })
  }
  const end = bottom + pad + 40 + extra + (turn ? reach : 0)
  if (y.title) labels.push(title(amount.lines, 4, 21, 'y'))
  if (x.title) labels.push(title(across.lines, left, end + 9, 'x'))
  return { outerWidth: right + 12, outerHeight: end + (x.title ? 24 + across.extra : 0),
    x: left, y: top, width: right - left, height: bottom - top, step, labels, category, value }
}
