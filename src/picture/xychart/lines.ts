/** A missing point ends a run, including one with only a dot. */
import type { Plot } from './names.js'
import type { Chart, Scales } from './scale.js'

interface Dot {
  x: number
  y: number
  label?: string
}

/** Places every measured point, preserving breaks in each series. */
export function linesOf({ series, isLying }: Chart, s: Scales, plot: Plot) {
  return series.flatMap(({ type, points }, id) => {
    if (type !== 'line') return []
    const runs: Dot[][] = []
    let run: Dot[] = []
    for (const [i, { y, label }] of points.entries()) {
      if (y === undefined) {
        run = []
        continue
      }
      if (!run.length) runs.push(run)
      const a = plot.category(s.place(i, points.length))
      const b = plot.value(s.axis.fraction(y))
      run.push({ x: isLying ? b : a, y: isLying ? a : b, label })
    }
    return runs.map(dots => ({ id, dots }))
  })
}

/** The continuous runs of all lines. */
export type Lines = ReturnType<typeof linesOf>
