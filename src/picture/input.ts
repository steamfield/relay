/** Checks what a picture says before Mermaid or a page gets it. Layout and the payload share these rules. */
import type { Picture, PictureData, PictureKind } from '../contract.js'
import { readColor } from '../color/value.js'
import { LayoutError } from '../layout/error.js'
import { check, Invalid, list, number, oneOf, optional, record, text, type Rule } from '../payload/check.js'
import { dataRule, OverLimit } from './data.js'
import { pictureTypes, seriesOf, variablesOf, type OptionRule, type PictureType, type Variable } from './kinds.js'

/** The most bytes a fence can have. */
const mostSource = 32_768
/** How many more its source can have where the reader writes a range, or a short ID or tag for each commit. */
const mostAdded: Partial<Record<PictureKind, number>> = { xychart: 8192, gitGraph: 2048 }
const farthest = 0x7fff_ffff

/** Whether Mermaid would look for settings at the top. It passes blank lines and comments on the way. */
function hasFrontMatter(source: string) {
  const first = source.split(/[\r\n]/).find((line) => line.trim() && !line.trim().startsWith('%%'))
  return !!first?.trim().startsWith('---')
}
const directive = /%%\{\s*\w/

const sourceRule = (kind: PictureKind): Rule<string> => (raw, at) => {
  check(typeof raw === 'string' && raw.isWellFormed(), at)
  const most = mostSource + (mostAdded[kind] ?? 0)
  if (new TextEncoder().encode(raw).length > most)
    throw new OverLimit(at, 'Block exceeds 32 KiB.', 'Split the explanation.')
  check(!hasFrontMatter(raw) && !directive.test(raw), at, 'A picture’s source can’t have settings.')
  return raw
}

function optionRule(option: OptionRule): Rule<string | number | boolean> {
  if (option.type === 'number') return number(option.min, option.max, false)
  if (option.type === 'text') return text(option.most, true)
  return option.type === 'flag' ? oneOf(true, false) : oneOf(...option.choices)
}
const optionsRule = ({ options }: PictureType) =>
  record(Object.fromEntries(Object.entries(options).map(([name, option]) => [name, optional(optionRule(option))])))

const place = number(0, farthest)
const color: Rule<string> = (raw, at) => {
  const written = text(256)(raw, at)
  check(readColor(written, '#ffffff'), at, 'Expected a color.')
  return written
}
const ownColor = record({
  name: text(80),
  color,
  use: oneOf('area', 'ground', 'text', 'line'),
  on: optional(text(20)),
  range: record({ start: place, end: place, line: place, column: place, endColumn: optional(place) }),
})

/** Reads the colors, which are in the order of the variables because a drawing names them by their place. */
function ownRule(variables: readonly Variable[]): Rule<Picture['own']> {
  const givable = variables.filter(({ use }) => use)
  const named = new Map(givable.map((variable) => [variable.from ?? variable.name, variable]))
  const order = [...named.keys()]
  const read = list(ownColor, order.length)
  return (raw, at) => {
    const own = read(raw, at)
    for (const [i, { name, use, on }] of own.entries()) {
      const here = `${at}[${i}]`
      const variable = named.get(name)
      check(variable && variable.use === use, here + '.name', 'Unknown color.')
      check(!i || order.indexOf(name) > order.indexOf(own[i - 1].name), here + '.name', 'Colors are out of order.')
      const behind = /^own(0|[1-9]\d?)$/.exec(on ?? '')
      check(on === variable.on || (variable.on && behind && own[Number(behind[1])] && own[Number(behind[1])].use !== 'text'), here + '.on')
    }
    return own
  }
}

const kinds = Object.keys(pictureTypes) as PictureKind[]
const unread: Rule<unknown> = (raw) => raw
/** The fields every type has. The rest are read by the rules of its kind. */
const outline = record({
  kind: oneOf(...kinds),
  title: optional(text(80)),
  source: unread,
  options: unread,
  own: unread,
  data: unread,
})
/**
 * Reads a picture and refuses a kind Relay doesn't draw, front matter or a directive in its source, an option or
 * a color that isn't in `kinds.ts`, and anything over its limit.
 */
export const pictureRule: Rule<Picture> = (raw, at) => {
  const { source, options, own, data, ...rest } = outline(raw, at)
  const { kind } = rest
  // The data comes first, because the series of a chart have a color each.
  const said: PictureData = dataRule(kind)(data, at + '.data')
  return {
    ...rest,
    source: sourceRule(kind)(source, at + '.source'),
    options: optionsRule(pictureTypes[kind])(options, at + '.options') as Picture['options'],
    own: ownRule(variablesOf(kind, seriesOf(said)))(own, at + '.own'),
    data: said,
  }
}

/**
 * Returns a copy, which stays what was checked when the caller changes the picture during a drawing.
 *
 * @throws {LayoutError} If `pictureRule` refuses the picture.
 */
export function checkPicture(picture: Picture): Picture {
  try {
    return pictureRule(picture, '$.picture')
  } catch (cause) {
    if (cause instanceof OverLimit) throw new LayoutError(cause.message, cause.repair, { code: 'E_LIMIT', cause })
    if (!(cause instanceof Invalid)) throw cause
    throw new LayoutError(
      'Invalid picture for layout.',
      'Use a resolved Relay view and its measured state inventory.',
      { cause },
    )
  }
}
