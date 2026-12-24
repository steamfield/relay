/** The legend under an XY chart, which says what each bar and line is. */
import { oneLine } from '../contract.js'
import type { Picture, PictureSeries } from '../contract.js'
import { messageLine } from '../outline.js'
import { seriesOf, variablesOf } from '../picture/kinds.js'
import type { Draw } from './drawing.js'
import { text } from './ink.js'
import { authorEntry, wrap } from './legend.js'
import type { ColorOf } from './picture.js'
import { fillAndStroke, stroke, type Plates } from './plates.js'

const margin = 14
const wordsAt = 40
const between = 20
const firstRow = 16
const rowHeight = 32
const lastRow = 38
const kindWords = { bar: 'Bars', line: 'Line' }

/** What a series is called. Without a name it's counted among the bars or among the lines, as its color is. */
function nameOf({ name, type }: PictureSeries, place: number, all: readonly PictureSeries[]): string {
  const count = all.slice(0, place + 1).filter((one) => one.type === type).length
  return oneLine(name) || `${kindWords[type]} ${count}`
}

/** The roles the series have in the drawing, in their order. A color its author gave takes the place of Relay's. */
function rolesOf({ kind, data, own }: Picture): string[] {
  const series = seriesOf(data)
  return variablesOf(kind, series).slice(0, series.length).map(({ name, fill }) => {
    const given = own.findIndex((color) => color.name === name)
    return given < 0 ? fill : 'own' + given
  })
}

function sampleOf(type: PictureSeries['type'], role: string, colorOf: ColorOf): string {
  const color = colorOf(role)
  if (type === 'line') return `<path d="M0 10H30" fill="none" ${stroke(color)} stroke-width="2"/>`
  return `<rect width="30" height="20" ${fillAndStroke(color, colorOf('stroke'))} stroke-width="1.25"/>`
}

/**
 * Returns what draws the legend of a chart with two series or more. `drawing.ts` calls it with the place it has.
 *
 * @param colorOf - The same colors as the drawing's, so an author's color that had to change is the same in both.
 */
export function seriesLegend(
  picture: Picture, colorOf: ColorOf, { ordinary: p }: Plates,
): NonNullable<ReturnType<Draw>['legend']> {
  const series = picture.data.kind === 'xychart' ? picture.data.series : []
  const roles = rolesOf(picture)
  return (left, top, width) => {
    const available = width - 2 * margin
    let x = margin, y = firstRow, markup = ''
    for (const [i, one] of series.entries()) {
      const name = nameOf(one, i, series)
      // Only for how much room the words take, which `legend.ts` knows.
      const { size, extra } = authorEntry(name, {}, p, false, available)
      if (x > margin && x + size > width - margin) {
        x = margin
        y += rowHeight
      }
      const lines = wrap(name, available - wordsAt)
      const words = lines.map((line, n) => text(line, wordsAt, 15 + n * messageLine, p.heading)).join('')
      const sample = sampleOf(one.type, roles[i], colorOf)
      markup += `<g transform="translate(${left + x} ${top + y})">${sample}${words}</g>`
      x += size + between
      y += extra
    }
    return { markup: `<g data-legend="">${markup}</g>`, height: y + lastRow }
  }
}
