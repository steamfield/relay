/** Gives Mermaid a marker color for each role, and turns what it drew into a marked drawing. */
import type { OwnColor, PictureKind } from '../contract.js'
import { pictureTypes, type Variable } from './kinds.js'
import { isMarkedAttribute, isMarkedElement } from './svg.js'

/** The role a marker stands for, where it fills and where it draws a line. */
export type Markers = ReadonlyMap<string, { fill: string; stroke: string }>

const firstMarker = 0x0b0001
const markerAt = (place: number) => '#' + (firstMarker + place).toString(16).padStart(6, '0')

/** The roles of one variable. A color its author gave takes the place of the role it was given for. */
function rolesOf({ name, from = name, use, fill, stroke = fill }: Variable, own: readonly OwnColor[]) {
  const given = use ? own.findIndex((color) => color.name === from) : -1
  if (given < 0) return { fill, stroke }
  const role = 'own' + given
  return { fill: role, stroke: stroke === fill ? role : stroke }
}

/** Returns Mermaid's theme variables, each with a marker of its own, and what each marker stands for. */
export function variables(
  kind: PictureKind,
  own: readonly OwnColor[],
): { variables: Record<string, unknown>; markers: Markers } {
  const { variables, fixed } = pictureTypes[kind]!
  return {
    variables: { ...fixed, ...Object.fromEntries(variables.map(({ name }, i) => [name, markerAt(i)])) },
    markers: new Map(variables.map((variable, i) => [markerAt(i), rolesOf(variable, own)])),
  }
}

/** One tag, or the text up to the next one. Mermaid escapes every `<` that isn't a tag. */
const piece = /<(\/?)([a-zA-Z]+)((?: [\w:-]+="[^"]*")*)(\/?)>|[^<]+/gy
const attribute = / ([\w:-]+)="([^"]*)"/g
/** What Mermaid writes for scripts, styles and screen readers. Some of it repeats the author's text. */
const isLeftOut = (name: string) => /^(?:id|class|style|role|opacity|aria-.+|data-.+)$/.test(name)
/** Raised, lowered, underlined and struck text in a label. Relay shows a label plain, on one baseline. */
const labelStyles = ['dy', 'text-decoration']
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
