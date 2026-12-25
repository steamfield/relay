/** Bars share a baseline and keep their series order within each category. */
import type { Plot } from './names.js'
import type { Chart, Scales } from './scale.js'

/** Places the face and the offset color, trimming the color at the baseline. */
export function barsOf({ series, isLying }: Chart, s: Scales, plot: Plot) {
  if (!s.bars) return []
  const base = plot.value(s.axis.zero)
  const pitch = Math.min(72, plot.step * (s.bars > 1 ? 0.9 : 0.76) / s.bars)
  const thick = pitch - (s.bars > 1 ? 6 : 0)
  let index = 0
  return series.flatMap(({ type, points }, id) => {
    if (type !== 'bar') return []
    const offset = (index++ - (s.bars - 1) / 2) * pitch
    return points.flatMap(({ y, label }, i) => {
      if (y === undefined) return []
      const center = plot.category(s.place(i, points.length)) + offset
      const end = plot.value(s.axis.fraction(y))
      const start = Math.min(end, base)
      const length = Math.abs(end - base)
      const side = center - thick / 2
      const face = isLying ? { x: start, y: side, width: length, height: thick }
        : { x: side, y: start, width: thick, height: length }
      const shift = Math.min(5, length)
      const color = isLying
        ? { x: start + shift, y: side + 5, width: length - shift, height: thick }
        : { x: side + 5, y: start + shift, width: thick, height: length - shift }
      return [{ id, face, color, end, center, length, thick, amount: y, label }]
    })
  })
}

/** Bars in drawing order. */
export type Bars = ReturnType<typeof barsOf>
