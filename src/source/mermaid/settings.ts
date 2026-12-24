/** Reads the settings an author gave a picture. Mermaid never sees them, only what Relay takes from them. */
import { decodeEntities } from '@mermaid-js/core/text'
import type { PreprocessResult, YamlPair } from '@mermaid-js/core/preprocess'
import { readColor } from '../../color/value.js'
import type { OwnColor, Picture, PictureKind } from '../../contract.js'
import {
  pictureTypes, variablesOf, type OptionRule, type PictureType, type SeriesTypes, type Variable,
} from '../../picture/kinds.js'
import type { Notice } from '../notices.js'
import type { Locate, Range } from './parse.js'
import { openPreamble } from './preamble.js'

/** What Relay takes from the front matter and the directives. */
export interface Settings {
  /** The title in the front matter, or an empty string. */
  title: string
  options: Picture['options']
  /** In the order of `variablesOf`, with places in the source. */
  own: OwnColor[]
  warnings: Notice[]
}

/** One key of the settings, from YAML or JSON. */
interface Setting {
  key: string
  range: Range
  /** Left out for a list or a map. */
  value?: unknown
  valueRange: Range
  /** The keys of a map. */
  inside?: Setting[]
}

function fromYaml({ key, keyRange, value }: YamlPair): Setting {
  const setting = { key, range: keyRange, valueRange: value?.range ?? keyRange }
  if (value?.kind === 'map') return { ...setting, inside: value.pairs.map(fromYaml) }
  return value?.kind === 'scalar' ? { ...setting, value: value.value } : setting
}

/** Mermaid gives a directive's JSON without places, so every key has the directive's. */
function fromJson(args: object, range: Range): Setting[] {
  return Object.entries(args).map(([key, value]) => {
    const setting = { key, range, valueRange: range }
    if (Array.isArray(value)) return setting
    return value && typeof value === 'object' ? { ...setting, inside: fromJson(value, range) } : { ...setting, value }
  })
}

/** Every setting in the order Mermaid applies them. What isn't a map of settings has its name and nothing else. */
function written(keys: YamlPair[], { directives, diagnostics }: PreprocessResult, source: string): Setting[] {
  const front = keys.map(fromYaml).filter(({ key }) => key !== 'title').flatMap((setting) => {
    if (setting.key === 'config' && setting.inside) return setting.inside
    // Mermaid takes no settings from beside `config`, so what's inside them isn't read.
    return [{ ...setting, inside: undefined }]
  })
  const direct = directives.flatMap(({ kind, name, args, range }) =>
    kind === 'init' && args && typeof args === 'object' && !Array.isArray(args)
      ? fromJson(args, range)
      : [{ key: name, range, valueRange: range }])
  // Mermaid drops a key such as __proto__ from the JSON before anyone can read it.
  const unsafe = diagnostics.filter(({ code }) => code === 'DIRECTIVE_UNSAFE_KEY').map(({ range }) => {
    const around = directives.find((directive) => directive.range.end > range.start)!.range
    return { key: source.slice(range.start + 1, range.end - 1), range: around, valueRange: around }
  })
  return [...front, ...direct, ...unsafe]
}

/** Checks an option's value. A size among the theme's variables can be text, such as "5px". A name has to show. */
function readOption(rule: OptionRule, value: unknown): string | number | boolean | undefined {
  if (rule.type === 'flag') return typeof value === 'boolean' ? value : undefined
  if (rule.type === 'number') {
    const size = rule.variable && typeof value === 'string' && /^\s*(\d+(?:\.\d+)?|\.\d+)(?:px)?\s*$/.exec(value)
    const number = size ? Number(size[1]) : value
    return typeof number === 'number' && number >= rule.min && number <= rule.max ? number : undefined
  }
  if (typeof value !== 'string') return
  if (rule.type === 'choice') return rule.choices.includes(value) ? value : undefined
  const shown = decodeEntities(value)
  return shown.trim() && [...value].length <= rule.most && !/\p{Cc}/u.test(value + shown) ? value : undefined
}

/** Finds an author's name for each color that can be set, in the order of the variables. */
function colorsOf(variables: readonly Variable[]) {
  const colors = new Map<string, Variable>()
  for (const variable of variables) {
    const { name, from = name, use } = variable
    if (use && !colors.has(from)) colors.set(from, variable)
  }
  return colors
}

/** The setting that has a color for each series. */
const colorList = 'plotColorPalette'
/**
 * One color of a list such as `#0f3d5c, rgb(1, 2, 3)`, where a comma can be in a color too. A bracket that is never
 * closed takes the rest of the list.
 */
const listedColor = /(?:[^,(]|\([^)]*\)?)+/g

const isColor = (value: unknown): value is string => typeof value === 'string' && !!readColor(value, '#ffffff')

/** Gives each color of the series a name of its own, because an author writes them as one list. */
function eachColor(setting: Setting): Setting[] {
  if (setting.key !== colorList || typeof setting.value !== 'string') return [setting]
  return (setting.value.match(listedColor) ?? []).map((value, i) => ({ ...setting, key: setting.key + i, value }))
}

/** Collects what Relay takes, where a later setting replaces an earlier one. Returns the settings it leaves out. */
function take(
  settings: Setting[], type: PictureType, colors: ReadonlyMap<string, Variable>,
  options: Picture['options'], own: Map<string, OwnColor>, locate: Locate,
) {
  function takesColor({ key, value, valueRange }: Setting, within?: string) {
    const variable = colors.get(key)
    if (!variable || variable.within !== within) return false
    if (!isColor(value)) return false
    own.set(key, { name: key, color: value.trim(), use: variable.use!, range: locate(valueRange) })
    return true
  }
  function takesOption({ key, value }: Setting, variable: boolean) {
    const rule = Object.hasOwn(type.options, key) ? type.options[key] : undefined
    const read = rule && !!rule.variable === variable ? readOption(rule, value) : undefined
    if (read === undefined) return false
    options[key] = read
    return true
  }
  /** Takes a color, or a list of them in place of the whole list before it. Says whether nothing in it was left out. */
  function takesColors(setting: Setting, within: string) {
    const isList = setting.key === colorList
    // A list can have more colors than there are series. Those have nothing to color, as in Mermaid.
    const parts = eachColor(setting).filter(({ key }) => !isList || colors.has(key))
    if (isList && parts.some(({ value }) => isColor(value)))
      for (const name of own.keys()) if (name.startsWith(colorList)) own.delete(name)
    return parts.length > 0 && !parts.map((part) => takesColor(part, within)).includes(false)
  }
  /** A map of colors inside the theme's variables is only left out by the names in it that Relay doesn't take. */
  function leftOfTheme(setting: Setting): Setting[] {
    const { key, inside } = setting
    if (inside && type.variables.some(({ within }) => within === key))
      return inside.filter((entry) => !takesColors(entry, key))
    return takesColor(setting) || takesOption(setting, true) ? [] : [setting]
  }
  return settings.flatMap((setting) => {
    const { key, inside } = setting
    if (inside && key === 'themeVariables') return inside.flatMap(leftOfTheme)
    if (inside && key === type.section) return inside.filter((entry) => !takesOption(entry, false))
    return [setting]
  })
}

/** Puts the colors in the order of the variables, and says what each text is on, which can be the author's too. */
function inPlace(own: ReadonlyMap<string, OwnColor>, colors: ReadonlyMap<string, Variable>): OwnColor[] {
  const given = [...colors].filter(([name]) => own.has(name))
  return given.map(([name, { on }]) => {
    if (!on) return own.get(name)!
    const behind = given.findIndex(([, { use, fill }]) => use !== 'text' && fill === on)
    return { ...own.get(name)!, on: behind < 0 ? on : 'own' + behind }
  })
}

/**
 * Reads them in Mermaid's order, where a directive wins over the front matter and the last one wins.
 *
 * @param series - The bars and lines of an XY chart. Each has a color its author can set.
 * @throws An error with a `diagnostic` at a title Relay can't show, or a directive that is never closed.
 */
export function readSettings(kind: PictureKind, source: string, locate: Locate, series?: SeriesTypes): Settings {
  const { title, keys, preamble } = openPreamble(source, locate)
  const options: Picture['options'] = {}
  const own = new Map<string, OwnColor>()
  const colors = colorsOf(variablesOf(kind, series))
  const left = take(written(keys, preamble, source), pictureTypes[kind], colors, options, own, locate)
  const names = [...new Set(left.map(({ key }) => key))]
  const warnings: Notice[] = names.length ? [{
    code: 'W_IGNORED', places: [locate(left[0].range)],
    message: () => 'Relay ignores these settings: ' + names.join(', ') + '.',
    repair: 'Remove them, or keep them for Mermaid.',
  }] : []
  return { title, options, own: inPlace(own, colors), warnings }
}
