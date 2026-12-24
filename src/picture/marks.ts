/** Gives Mermaid a marker color for each role, and turns what it drew into a marked drawing. */
import type { OwnColor, Picture } from '../contract.js'
import { pictureTypes, seriesOf, variablesOf, type Variable } from './kinds.js'
import { isMarkedAttribute, isMarkedElement } from './svg.js'

/** The role a marker stands for, where it fills and where it draws a line. */
export type Markers = ReadonlyMap<string, { fill: string; stroke: string }>

const firstMarker = 0x0b0001
/** Mermaid has the colors of all series in one list. */
const plotColor = 'plotColorPalette'
const markerAt = (place: number) => '#' + (firstMarker + place).toString(16).padStart(6, '0')

/** Finds the role of each color its author gave, by the role it takes the place of. */
function givenRoles(variables: readonly Variable[], own: readonly OwnColor[]) {
  const roles = new Map<string, string>()
  for (const { name, from = name, use, fill } of variables) {
    const place = use ? own.findIndex((color) => color.name === from) : -1
    if (place >= 0 && !roles.has(fill)) roles.set(fill, 'own' + place)
  }
  return roles
}

/** The roles of one variable. A color its author gave takes the place of the role it was given for. */
function rolesOf(variable: Variable, own: readonly OwnColor[], given: ReadonlyMap<string, string>) {
  const { name, from = name, use, fill, stroke = fill, on, words } = variable
  const place = use ? own.findIndex((color) => color.name === from) : -1
  if (place >= 0) {
    const role = 'own' + place
    return { fill: words ? 'text-' + role : role, stroke: stroke === fill ? role : stroke }
  }
  const behind = on && given.get(on)
  // The outline of a branch's highlighted commit has the branch's color.
  return { fill: behind ? 'on-' + behind : fill, stroke: (/^line\d/.test(stroke) && given.get(stroke)) || stroke }
}

/** Returns Mermaid's theme variables, each with a marker of its own, and what each marker stands for. */
export function variables(picture: Picture): { variables: Record<string, unknown>; markers: Markers } {
  const { kind, own } = picture
  const all = variablesOf(kind, seriesOf(picture.data))
  const given = givenRoles(all, own)
  const values: Record<string, unknown> = { ...pictureTypes[kind].fixed }
  const within: Record<string, unknown> = {}
  const plots: string[] = []
  for (const [i, { name, within: map, repeat }] of all.entries()) {
    const marker = markerAt(i)
    if (name.startsWith(plotColor)) plots.push(marker)
    else if (map) within[name] = marker
    else values[name] = repeat ? Array<string>(repeat).fill(marker) : marker
  }
  if (plots.length) within[plotColor] = plots.join(', ')
  if (Object.keys(within).length) values.xyChart = within
  return { variables: values, markers: new Map(all.map((variable, i) => [markerAt(i), rolesOf(variable, own, given)])) }
}

/** One tag, or the text up to the next one. Mermaid escapes every `<` that isn't a tag. */
const piece = /<(\/?)([a-zA-Z]+)((?: [\w:-]+="[^"]*")*)(\/?)>|[^<]+/gy
const attribute = / ([\w:-]+)="([^"]*)"/g
/** What Mermaid writes for scripts, styles and screen readers. Some of it repeats the author's text. */
const isLeftOut = (name: string) => /^(?:id|class|style|role|opacity|aria-.+|data-.+)$/.test(name)
/** Raised, lowered, underlined and struck text and code in a label. Relay shows a label plain, on one baseline. */
const labelStyles = ['dy', 'text-decoration', 'font-family']
/** Relay says these itself, as text beside the drawing. */
const spokenElements = ['title', 'desc']
const rootAttributes = ['xmlns', 'viewBox']
/** The root's size is how it fills its place on a page. The drawing's own is in its view box. */
const rootSize = ['width', 'height']

function paintOf(name: 'fill' | 'stroke', color: string, markers: Markers) {
  if (color === 'none' || color === 'transparent') return color
  const roles = markers.get(color.toLowerCase())
  if (!roles) throw new Error(`Mermaid chose a color of its own: ${name}="${color}".`)
  return '@' + roles[name]
}

/** Writes the attributes of one tag again, in their order. */
function attributesOf(element: string, written: string, markers: Markers): string {
  let kept = ''
  for (const [, name, value] of written.matchAll(attribute)) {
    const isRoot = element === 'svg'
    if (isLeftOut(name) || (isRoot && rootSize.includes(name))) continue
    if (element === 'tspan' && labelStyles.includes(name)) continue
    if (!isMarkedAttribute(name) && !(isRoot && rootAttributes.includes(name)))
      throw new Error(`Mermaid drew a <${element}> with an unknown attribute, ${name}.`)
    const isPaint = name === 'fill' || name === 'stroke'
    kept += ` ${name}="${isPaint ? paintOf(name, value, markers) : value}"`
  }
  return kept
}

/**
 * Writes the shapes and words Mermaid drew in the form `parseMarked` reads, with a role for each marker.
 *
 * @throws If the drawing has a color, an element or an attribute that Relay doesn't know.
 */
export function marked(svg: string, markers: Markers): string {
  let drawing = ''
  let end = 0
  /** The name of the element being left out with everything in it. */
  let skipped: string | undefined
  for (const [text, slash, name, attributes, alone] of svg.matchAll(piece)) {
    end += text.length
    if (skipped) {
      if (slash && name === skipped) skipped = undefined
    } else if (!name) drawing += text
    else if (spokenElements.includes(name)) skipped = name
    // A link in a label. Its words stay.
    else if (name === 'a') continue
    else if (!isMarkedElement(name)) throw new Error(`Mermaid drew an unknown element, <${name}>.`)
    else drawing += `<${slash}${name}${attributesOf(name, attributes, markers)}${alone}>`
  }
  if (end !== svg.length) throw new Error('Mermaid drew markup that Relay can’t read.')
  return drawing
}
