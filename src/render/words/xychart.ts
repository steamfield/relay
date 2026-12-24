/** What an XY chart says: a table with a column for each series. */
import type { PictureData, PictureSeries } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'
import { table } from './markup.js'

type ChartData = Extract<PictureData, { kind: 'xychart' }>

const kindNames = { bar: 'Bars', line: 'Line' }
/** What the table has where a series has no value. */
const missing = '–'

/** Names every series. One without a name has the y axis's title when it's alone, else "Bars 1" or "Line 1". */
export function seriesNames({ y, series }: ChartData): string[] {
  const counts = { bar: 0, line: 0 }
  const alone = series.length === 1 ? y.title : ''
  return series.map(({ type, name }) => {
    const numbered = kindNames[type] + ' ' + ++counts[type]
    return name || alone || numbered
  })
}

/** Leaves out the last digits of a place such as 0.30000000000000004, so two series can share it. */
const roundPlace = (x: string) => String(Number(Number(x).toPrecision(12)))

/** Gives each place a key of its own, such as "2:Jan" for the second Jan, because names on an axis can repeat. */
function keysOf(places: string[]): string[] {
  const counts = new Map<string, number>()
  return places.map((place) => {
    const count = (counts.get(place) ?? 0) + 1
    counts.set(place, count)
    return count + ':' + place
  })
}
const placeOf = (key: string) => key.slice(key.indexOf(':') + 1)

/** Sorts places on an axis of numbers in its own direction, which can be from high to low. */
function alongNumbers(keys: string[], series: PictureSeries[]): string[] {
  const falls = series.some(({ points }) => Number(points[0].x) > Number(points.at(-1)!.x))
  return keys.toSorted((a, b) => (Number(placeOf(a)) - Number(placeOf(b))) * (falls ? -1 : 1))
}

/** Sorts places by the names of the axis. A series written above its axis can have others, and those come last. */
function alongNames(keys: string[], names: string[]): string[] {
  const order = keysOf(names)
  return [...order.filter((key) => keys.includes(key)), ...keys.filter((key) => !order.includes(key))]
}

const cellOf = ({ y, label }: PictureSeries['points'][number]) =>
  y === undefined ? missing : y + (label ? ` (${label})` : '')

/** One row for each place where a value is plotted, in the order of the axis. */
function rowsOf({ x: { names }, series }: ChartData): string[][] {
  const columns = series.map(({ points }) => {
    const keys = keysOf(points.map(({ x }) => (names ? x : roundPlace(x))))
    return new Map(points.map((point, i) => [keys[i], cellOf(point)]))
  })
  const keys = [...new Set(columns.flatMap((column) => [...column.keys()]))]
  const sorted = names ? alongNames(keys, names) : alongNumbers(keys, series)
  return sorted.map((key) => [placeOf(key), ...columns.map((column) => column.get(key) ?? missing)])
}

export function xyChartWords(data: ChartData): PictureWords {
  const names = seriesNames(data)
  const rows = rowsOf(data)
  return {
    label: 'See the numbers',
    html: table([data.x.title || 'Name', ...names], rows),
    spoken: rows
      .map(([place, ...values]) => `${place}: ${values.map((value, i) => names[i] + ' ' + value).join(', ')}.`)
      .join(' '),
  }
}
