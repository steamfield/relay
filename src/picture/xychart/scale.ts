/** Ranges and evenly spaced numbers for either axis. */
import type { PictureData } from '../../contract.js'

/** The resolved axes and series. */
export type Chart = Extract<PictureData, { kind: 'xychart' }>

/** Prints a set of numbers with the same precision, keeping very large and small numbers short. */
export function numbers(values: number[]) {
  const scientific = values.some(v => Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6))
  const parts = values.map(v => (scientific ? v.toExponential() : String(v)).split('e')[0])
  const decimals = Math.max(0, ...parts.map(s => s.split('.')[1]?.length ?? 0))
  const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return values.map(v => scientific ? v.toExponential(decimals) : format.format(v))
}

function extent(values: number[], bars: boolean) {
  if (bars || !values.length) values = [...values, 0]
  const low = Math.min(...values)
  const high = Math.max(...values)
  if (low !== high) return [low, high]
  if (!low) return [0, 1]
  const pad = Math.abs(low) / 5 || Number.MIN_VALUE
  return [Math.max(-Number.MAX_VALUE, low - pad), Math.min(Number.MAX_VALUE, high + pad)]
}

function ticks(low: number, high: number, fixed: boolean) {
  const span = high - low
  const target = (Number.isFinite(span) ? span / 5 : high / 5 - low / 5) || Number.MIN_VALUE
  const unit = 10 ** Math.floor(Math.log10(target)) || Number.MIN_VALUE
  for (const multiple of [1, 2, 5, 10, 20]) {
    const step = unit * multiple
    const start = Math.floor(low / step)
    const count = Math.ceil(high / step) - start
    if (count > 5 || !Number.isFinite(step)) continue
    const round = Array.from({ length: count + 1 }, (_, i) => {
      const value = (start + i) * step
      const short = Number(value.toPrecision(15))
      return Math.abs(short - value) < step / 100 ? short : value
    })
    const from = fixed ? low : Math.min(low, round[0])
    const to = fixed ? high : Math.max(high, round[count])
    const ends = [Number.isFinite(from) ? from : low, Number.isFinite(to) ? to : high]
    // Leave room between an author's end and its nearest round number.
    const gap = fixed ? step * 0.45 : 0
    const inside = round.filter(v => v - ends[0] > gap && ends[1] - v > gap)
    return [...new Set([ends[0], ...inside, ends[1]])]
  }
  throw new Error('No finite step for the axis.')
}

function scale([a, b]: number[], fixed: boolean) {
  const values = ticks(Math.min(a, b), Math.max(a, b), fixed)
  if (a > b) values.reverse()
  const first = values[0]
  const last = values[values.length - 1]
  const span = last - first
  const fraction = (v: number) => Number.isFinite(span)
    ? (v - first) / span : (v / 2 - first / 2) / (last / 2 - first / 2)
  const labels = numbers(values).map((text, i) => ({ text, at: fraction(values[i]) }))
  return { fraction, labels, zero: Math.min(1, Math.max(0, fraction(0))) }
}

/**
 * Measures the two scales, including zero for bars without an explicit range.
 * @throws If a range has no finite step.
 */
export function scales({ x, y, series }: Chart) {
  const bars = series.filter(s => s.type === 'bar').length
  const values = series.flatMap(s => s.points.flatMap(p => p.y ?? []))
  const count = Math.max(x.range ? 2 : 1, x.names?.length ?? 0, ...series.map(s => s.points.length))
  const axis = scale(y.range ?? extent(values, !!bars), !!y.range)
  const names = x.names ?? series.find(s => s.points.length === count)?.points.map(p => p.x) ?? []
  const labels = x.range ? scale(x.range, true).labels : names.map((text, i) => ({ text, at: i / (count - 1 || 1) }))
  const place = (i: number, length: number) => i / ((x.range ? length : count) - 1 || 1)
  return { bars, count, axis, labels, place, negative: bars > 0 && values.some(v => v < 0) }
}

/** The numbers and names to fit around the plot. */
export type Scales = ReturnType<typeof scales>
