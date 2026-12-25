/** Places axis labels at reading size. */
import { wordsWidth, wrapped } from '../drawing/measure.js'
import type { Area } from '../drawing/print.js'
import type { Scales } from './scale.js'

/** One axis label, possibly turned or in several rows. */
export interface Label {
  lines: string[]
  x: number
  y: number
  turn?: number
  anchor: 'middle' | 'end' | 'start'
  variable: string
}

/** The plot bounds and the places on both axes. */
export interface Plot extends Area {
  step: number
  outerWidth: number
  outerHeight: number
  labels: Label[]
  category: (fraction: number) => number
  value: (fraction: number) => number
}

/** Measures each name with its line breaks intact, and wraps it where it's wider than `most`. */
export function measured(labels: Scales['labels'], most = Infinity) {
  return labels.map(({ text, at }) => {
    const lines = most === Infinity ? text.split('\n') : wrapped(text, most, 13)
    return { lines, at, width: Math.max(...lines.map(s => wordsWidth(s, 13))), extra: (lines.length - 1) * 17 }
  })
}

/** Minimum distance between the first and last marks at a given spacing. */
export function span(labels: { at: number }[], spacing: number) {
  return Math.max(0, ...labels.slice(1).map(({ at }, i) => spacing / (at - labels[i].at)))
}

/** A title stays level in both orientations. */
export function title(lines: string[], x: number, y: number, axis: string): Label {
  return { lines, x, y, variable: axis + 'AxisTitleColor', anchor: 'start' }
}

/** Each extra title line needs the same leading as the printed words. */
export function titleLines(text: string, width: number) {
  const lines = text ? wrapped(text, Math.max(30, width - 4), 14, 600) : []
  return { lines, extra: Math.max(0, lines.length - 1) * 19 }
}
