/** What an XY chart says: a table with a column for each series. */
import { oneLine, type PictureData, type PictureSeries } from '../../contract.js'
import { seriesNames } from '../../picture/series-names.js'
import { numbers } from '../../picture/xychart/numbers.js'
import { table, type PictureWords } from './markup.js'

type ChartData = Extract<PictureData, { kind: 'xychart' }>

/** What the table has where a series has no value. */
const missing = '–'

/**
 * Gives places that differ only by rounding, such as 0.3 and 0.30000000000000004, the same text, so two series can
 * share a row. How much is rounding depends on the length of the axis.
 */
function placesOnNumbers(series: PictureSeries[]): (x: string) => string {
  const places = series.flatMap(({ points }) => points.map(({ x }) => Number(x)))
  const least = Math.min(...places)
  const rounding = (Math.max(...places) - least) * 1e-9 || 1
  const texts = new Map<number, string>()
  return (x) => {
    const step = Math.round((Number(x) - least) / rounding)
    const short = Number(Number(x).toPrecision(12))
    if (!texts.has(step)) texts.set(step, String(Math.abs(short - Number(x)) < rounding ? short : Number(x)))
    return texts.get(step)!
  }
}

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

/** Sorts places by the names of the axis. A view made by hand can have others, and those come last. */
function alongNames(keys: string[], names: string[]): string[] {
  const order = keysOf(names)
  return [...order.filter((key) => keys.includes(key)), ...keys.filter((key) => !order.includes(key))]
}

/** One row for each place where a value is plotted, in the order of the axis. */
function rowsOf({ x: { names }, series }: ChartData): string[][] {
  const textOf = names ? (x: string) => x : placesOnNumbers(series)
  const columns = series.map(({ points }) => {
    const keys = keysOf(points.map(({ x }) => textOf(x)))
    const values = numbers(points.flatMap(p => p.y ?? []))
    let next = 0
    return new Map(points.map(({ y, label }, i) => {
      const text = y === undefined ? missing : values[next++] + (label ? ` (${label})` : '')
      return [keys[i], text]
    }))
  })
  const keys = [...new Set(columns.flatMap((column) => [...column.keys()]))]
  const sorted = names ? alongNames(keys, names) : alongNumbers(keys, series)
  const places = sorted.map(placeOf)
  const words = names ? places.map(oneLine) : numbers(places.map(Number), false)
  return sorted.map((key, i) => [words[i], ...columns.map((column) => column.get(key) ?? missing)])
}

/** Says what the numbers are before them: "Temperature (C) by Time (s)." */
function measures(unit: string, across: string): string {
  if (!across) return unit && unit + '. '
  return `${unit ? unit + ' by' : 'By'} ${across}. `
}

export function xyChartWords(data: ChartData): PictureWords {
  const names = seriesNames(data)
  const rows = rowsOf(data)
  // A column with the same name says it already.
  const unit = names.includes(data.y.title) ? '' : oneLine(data.y.title)
  return {
    label: 'See the numbers',
    html: table([data.x.title || 'Name', ...names], rows, unit),
    spoken: measures(unit, oneLine(data.x.title)) + rows
      .map(([place, ...values]) => `${place}: ${values.map((value, i) => names[i] + ' ' + value).join(', ')}.`)
      .join(' '),
  }
}
