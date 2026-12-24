/** Checks what a picture says before Mermaid or a page gets it. Layout and the payload share these rules. */
import type { Picture, PictureData, PictureKind } from '../contract.js'
import { readColor } from '../color/value.js'
import { LayoutError } from '../layout/error.js'
import { check, Invalid, lines, list, number, oneOf, optional, record, text, type Rule } from '../payload/check.js'
import { pictureTypes, type OptionRule, type PictureType } from './kinds.js'

/** The most bytes a fence can have, so what's left of it for Mermaid has no more. */
const mostSource = 32_768
const farthest = 0x7fff_ffff

/** More of something than Relay draws. An author hears about it in the same words as when the source is read. */
class OverLimit extends Invalid {
  constructor(at: string, message: string, readonly repair: string) {
    super(at, message)
  }
}

/** Counts a list before anything in it is read. */
function atMost<T>(most: number, things: string, rule: Rule<T>): Rule<T[]> {
  const read = list(rule, most, 1)
  return (raw, at) => {
    if (Array.isArray(raw) && raw.length > most)
      throw new OverLimit(at, `A diagram can have up to ${most} ${things}.`, 'Split the diagram.')
    return read(raw, at)
  }
}

/** Whether Mermaid would look for settings at the top. It passes blank lines and comments on the way. */
function hasFrontMatter(source: string) {
  const first = source.split(/[\r\n]/).find((line) => line.trim() && !line.trim().startsWith('%%'))
  return !!first?.trim().startsWith('---')
}
const directive = /%%\{\s*\w/

const source: Rule<string> = (raw, at) => {
  check(typeof raw === 'string' && raw.isWellFormed(), at)
  if (new TextEncoder().encode(raw).length > mostSource) throw new OverLimit(at, 'Block exceeds 32 KiB.', 'Split the explanation.')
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
function ownRule({ variables }: PictureType): Rule<Picture['own']> {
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
      check(on === variable.on || (variable.on && behind && Number(behind[1]) < own.length), here + '.on')
    }
    return own
  }
}

/** What each type says. A name can be empty, and a line break in it is one its author wrote. */
const dataRules: Partial<Record<PictureKind, (type: PictureType) => Rule<PictureData>>> = {
  pie: ({ limits }) =>
    record({
      kind: oneOf('pie'),
      slices: atMost(
        limits.slices,
        'slices',
        record({ name: lines(80, true), value: number(0, Number.MAX_VALUE, false) }),
      ),
    }),
}

const kinds = Object.keys(pictureTypes) as PictureKind[]
const unread: Rule<unknown> = (raw) => raw
/** The fields every type has. The rest are read by the rules of its kind. */
const outline = record({
  kind: oneOf(...kinds),
  title: optional(text(80)),
  source,
  options: unread,
  own: unread,
  data: unread,
})
const rules = new Map(
  kinds.map((kind) => {
    const type = pictureTypes[kind]!
    return [kind, { options: optionsRule(type), own: ownRule(type), data: dataRules[kind]!(type) }]
  }),
)

/**
 * Reads a picture and refuses a kind Relay doesn't draw, front matter or a directive in its source, an option or
 * a color that isn't in `kinds.ts`, and anything over its limit.
 */
export const pictureRule: Rule<Picture> = (raw, at) => {
  const { options, own, data, ...rest } = outline(raw, at)
  const rule = rules.get(rest.kind)!
  return {
    ...rest,
    options: rule.options(options, at + '.options') as Picture['options'],
    own: rule.own(own, at + '.own'),
    data: rule.data(data, at + '.data'),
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
