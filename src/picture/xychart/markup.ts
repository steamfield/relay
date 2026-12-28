/** Prints the plot in layers, then its words and key. */
import { element, words } from '../drawing/elements.js'
import { key } from '../drawing/key.js'
import { pair } from '../drawing/path.js'
import { dot, layers, track, type Area } from '../drawing/print.js'
import { wordsOn } from '../drawing/roles.js'
import { seriesNames } from '../series-names.js'
import type { Bars } from './bars.js'
import type { Lines } from './lines.js'
import type { Plot } from './names.js'
import type { Chart, Scales } from './scale.js'
import type { captions } from './values.js'

type Role = (name: string) => string

function bar(face: Area, color: Area, fill: string, kind: 'bar-side' | 'bar-up' | 'sample') {
  const print = layers(kind, fill)
  return element('rect', { ...face, fill: 'face', print: print.face }) +
    element('rect', { ...color, fill, print: print.color }) +
    element('rect', { ...face, print: print.line, fill: 'none', stroke: 'stroke', 'stroke-width': 1.25 })
}

function axes(plot: Plot, s: Scales, role: Role, lying: boolean) {
  const { x, y, width, height } = plot
  const base = plot.value(s.axis.zero)
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: string) =>
    element('line', { x1, y1, x2, y2, stroke, 'stroke-width': 1.5 })
  const horizontal = (at: number, color: string) => line(x, at, x + width, at, color)
  const vertical = (at: number, color: string) => line(at, y, at, y + height, color)
  let svg = (lying ? vertical : horizontal)(base, role('xAxisLineColor'))
  const side = role('yAxisLineColor')
  if (side.startsWith('own')) svg += lying ? horizontal(y + height, side) : vertical(x, side)
  const ticks = (labels: Scales['labels'], place: Plot['value'], color: string, across: boolean) =>
    color.startsWith('own') ? labels.map(({ at }) => {
      const p = place(at)
      return across ? line(p, y + height, p, y + height + 5, color) : line(x - 5, p, x, p, color)
    }).join('') : ''
  return svg + ticks(s.labels, plot.category, role('xAxisTickColor'), !lying) +
    ticks(s.axis.labels, plot.value, role('yAxisTickColor'), lying)
}

/** Prints each series with the same sample and fill in the key. */
export function printChart(data: Chart, plot: Plot, s: Scales, role: Role, bars: Bars, lines: Lines,
  labels: ReturnType<typeof captions>, width: number) {
  const fills = data.series.map((_, i) => role('plotColorPalette' + i))
  const kind = data.isLying ? 'bar-side' : 'bar-up'
  let body = bars.map(b => bar(b.face, b.color, fills[b.id], kind)).join('') + axes(plot, s, role, !!data.isLying)
  for (const { dots, id } of lines)
    if (dots.length > 1) body += track('M' + dots.map(p => pair(p.x, p.y)).join('L'), fills[id], 5)
  for (const { dots, id } of lines)
    for (const p of dots) body += dot(p.x, p.y, 5, fills[id])
  for (const { lines, x, y, variable, anchor, turn } of plot.labels) {
    const title = variable.includes('Title')
    body += words(lines, x, y, { color: role(variable), anchor, turn,
      size: title ? 14 : 13, weight: title ? 600 : 400 })
  }
  for (const { lines, x, y, width, inside, point, annotation } of labels) {
    const fill = point === undefined ? undefined : fills[point]
    const color = fill?.startsWith('own') ? 'text-' + fill : inside === undefined ? 'ink' : wordsOn(fills[inside])
    body += words(lines, x + width / 2, y + (annotation ? 13 : 12), { color, anchor: 'middle',
      size: annotation ? 13 : 14, weight: annotation ? 400 : 600 })
  }
  const names = seriesNames(data)
  const entries = data.series.length < 2 ? [] : data.series.map(({ type }, i) => ({
    words: names[i],
    sample: type === 'line' ? track('M0,10L30,10', fills[i], 5) + dot(15, 10, 5, fills[i])
      : bar({ x: 0, y: 0, width: 28, height: 20 }, { x: 4, y: 4, width: 28, height: 16 }, fills[i], 'sample'),
  }))
  const legend = key(entries, 4, plot.outerHeight + 8, width - 8)
  return { body: body + legend.markup, height: plot.outerHeight + (entries.length ? legend.height + 18 : 0) }
}
