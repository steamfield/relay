/**
 * The one form a marked drawing can have, and the only code that reads it.
 *
 * A drawing can come from a payload someone changed, so this is a security boundary. What `parseMarked` returns
 * has only this:
 * - The elements in `holds`, where they can be nested, with a tag closed by its own name.
 * - The attributes in `looks` and `places`, and `print` inside the root, once each. Patterns match whole values,
 *   so none can hold a link, a script, a style, an entity or a real color. A fill or stroke is a role in `isPaint`.
 * - Finite numbers of at most six digits, and a view box with a size.
 * - Text inside `text`. It's plain, so whoever writes it into a page has to escape it.
 *
 * Anything else, such as a comment, CDATA, an entity of its own or space between elements, refuses the whole
 * drawing. Nothing is repaired. It reads forward once and every pattern has one way to match, so the time grows
 * with the length of the input and no faster.
 */
import { mostBytes } from './kinds.js'

/** The elements a marked drawing can have inside its root. */
export type MarkedName = 'g' | 'path' | 'circle' | 'rect' | 'polygon' | 'line' | 'text'

/** One element. A fill and a stroke name a role without its `@`, or are `none`. */
export interface MarkedElement {
  name: MarkedName
  /** Checked, with the character codes read. */
  attributes: Readonly<Record<string, string>>
  /** Text is plain, with the character codes read. It's only in a `text`. */
  children: readonly (MarkedElement | string)[]
}

/** A drawing that was read and checked. Layout, the payload and the renderer all work from this. */
export interface Marked {
  /** It doesn't always start at 0. */
  viewBox: { x: number; y: number; width: number; height: number }
  /** What everything inside inherits, such as the font size. */
  attributes: Readonly<Record<string, string>>
  children: readonly MarkedElement[]
}

/** The most pixels a drawing can have each way. */
export const mostPixels = 65_536

/** How high a drawing is when it's shown this wide, in whole pixels. */
export const heightAt = ({ width, height }: Marked['viewBox'], shown: number) =>
  Math.max(1, Math.round((height * shown) / width))

/** The most elements a drawing can have inside its root. */
export const mostElements = 5000
const mostDepth = 20

/** The one font a drawing names. It's the reader's own, as in every Relay figure. */
export const pictureFont = 'system-ui, sans-serif'
const namespace = 'http://www.w3.org/2000/svg'

/** Matches a whole value. */
const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`)
const size = String.raw`\d{1,6}(?:\.\d{1,6})?`
const number = '-?' + size
const pair = `${number},${number}`
const turn = String.raw`translate\(${pair}\)|rotate\(${number}(?:,${pair})?\)`
const stretch = `[ML]${pair}|Q${pair} ${pair}|A${size},${size} ${number} [01],[01] ${pair}|Z`

const paletteRoles = 'paper|ink|heading|muted|stroke|face|tint|plate|onPlate|plateStroke'
const numbered = '(?:[1-9]|1[0-2])'
const paint = whole(`none|@(?:${paletteRoles}|(?:on-)?fill${numbered}|ground${numbered})`)
const ownPaint = /^@(?:on-|text-|ground-)?own(0|[1-9]\d?)$/

type Check = (value: string, own: number) => boolean
const matches = (pattern: string): Check => {
  const expression = whole(pattern)
  return (value) => expression.test(value)
}
/** Whether a value is no paint or a role that exists. A color its author gave has to be one of `own`. */
const isPaint: Check = (value, own) => paint.test(value) || Number(ownPaint.exec(value)?.[1] ?? NaN) < own

/** What an element looks like. The root can have these too, and everything in it inherits them. */
const looks = new Map<string, Check>([
  ['fill', isPaint],
  ['stroke', isPaint],
  ['stroke-width', matches(size)],
  ['stroke-dasharray', matches(`none|${size}(?:(?:, ?| )${size}){0,7}`)],
  ['stroke-linejoin', matches('round')],
  ['font-family', (value) => value === pictureFont],
  ['font-size', matches(size)],
  ['font-weight', matches('[1-9]00')],
  ['text-anchor', matches('start|middle|end')],
])
/** Where an element is and what shape it has. */
const places = new Map<string, Check>([
  ['transform', matches(`(?:${turn})(?: (?:${turn})){0,3}`)],
  ['d', matches(`(?:${stretch})+`)],
  ['points', matches(`${pair}(?: ${pair})*`)],
  ...['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy'].map((name) => [name, matches(number)] as const),
  ...['r', 'rx', 'width', 'height'].map((name) => [name, matches(size)] as const),
  ['xml:space', matches('preserve')],
])
const kind = 'plate|plate-edge|plate-dark|area|dot|bar-up|bar-side|slice|track|sample'
const layer = whole(`(?:face|color|line):(?:${kind}):([a-zA-Z0-9-]+)`)
const isPrint: Check = (value, own) => {
  if (value === 'link' || value === 'head') return true
  const role = layer.exec(value)?.[1]
  // A text-own role only exists for words on a line, never for a shape.
  return !!role && !role.startsWith('text-') && isPaint('@' + role, own)
}
const elementChecks = new Map([...looks, ...places, ['print', isPrint] as const])

const shapes = ['g', 'path', 'circle', 'rect', 'polygon', 'line', 'text']
const holds = new Map<string, readonly string[]>([
  ['svg', shapes],
  ['g', shapes],
  ...shapes.filter(name => name !== 'g').map(name => [name, []] as const),
])

const opening = /<([a-z]+)/y
const attribute = / ([A-Za-z\d:-]+)="([^"<>&]*)"/y
const tagEnd = /\/?>/y
const closing = /<\/([a-z]+)>/y
const words = /[^<>]+/y

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const entity = /&(amp|lt|gt|quot|apos);/g
const strayAmpersand = /&(?!(?:amp|lt|gt|quot|apos);)/
/** What XML can't hold. */
const forbidden = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffe\uffff]/

/** Reads a source forward, one sticky pattern at a time. */
class Scanner {
  private at = 0
  constructor(private readonly source: string) {}

  /** Steps over what the pattern matches here, or stays. */
  take(pattern: RegExp): RegExpExecArray | undefined {
    pattern.lastIndex = this.at
    const match = pattern.exec(this.source)
    if (match) this.at = pattern.lastIndex
    return match ?? undefined
  }

  get isDone() {
    return this.at === this.source.length
  }
}

interface Tag {
  name: string
  attributes: Record<string, string>
  /** It closed itself, so nothing is in it. */
  isAlone: boolean
}

/** Reads one opening tag, with its attributes as written. */
function readTag(scanner: Scanner): Tag | undefined {
  const name = scanner.take(opening)?.[1]
  if (!name) return
  const attributes: Record<string, string> = {}
  for (let next; (next = scanner.take(attribute)); ) {
    const [, key, value] = next
    if (Object.hasOwn(attributes, key)) return
    attributes[key] = value
  }
  const end = scanner.take(tagEnd)
  return end && { name, attributes, isAlone: end[0] === '/>' }
}

/** Checks each attribute, and takes the `@` off a role. */
function checked(written: Record<string, string>, checks: Map<string, Check>, own: number) {
  const attributes: Record<string, string> = {}
  for (const [name, value] of Object.entries(written)) {
    if (!checks.get(name)?.(value, own)) return
    attributes[name] = checks.get(name) === isPaint ? value.replace('@', '') : value
  }
  return attributes
}

const fourNumbers = whole(`${number} ${number} ${size} ${size}`)

function readViewBox(written = ''): Marked['viewBox'] | undefined {
  if (!fourNumbers.test(written)) return
  const [x, y, width, height] = written.split(' ').map(Number)
  if (!width || !height || width > mostPixels || height > mostPixels) return
  return { x, y, width, height }
}

/** Reads the root's tag. */
function readRoot(scanner: Scanner, own: number): Omit<Marked, 'children'> | undefined {
  const tag = readTag(scanner)
  if (!tag || tag.name !== 'svg' || tag.isAlone) return
  const { xmlns, viewBox: box, ...rest } = tag.attributes
  const viewBox = readViewBox(box)
  const attributes = checked(rest, looks, own)
  return xmlns === namespace && viewBox && attributes ? { viewBox, attributes } : undefined
}

type Children = (MarkedElement | string)[]

/** Reads everything up to the root's closing tag. The stack has the elements that are still open. */
function readChildren(scanner: Scanner, own: number) {
  let printBytes = 0
  const root: Children = []
  const open = [{ name: 'svg', children: root }]
  for (let elements = 0; open.length; ) {
    const parent = open.at(-1)!
    const inside = holds.get(parent.name)!
    const closed = scanner.take(closing)
    if (closed) {
      if (closed[1] !== parent.name) return
      open.pop()
      continue
    }
    const text = scanner.take(words)?.[0]
    if (text) {
      if (parent.name !== 'text' || strayAmpersand.test(text)) return
      parent.children.push(text.replace(entity, (_, name) => entities[name]))
      continue
    }
    const tag = readTag(scanner)
    if (!tag || !inside.includes(tag.name) || ++elements > mostElements) return
    const attributes = checked(tag.attributes, elementChecks, own)
    if (!attributes) return
    // A print is ASCII. Text that looks like an attribute still counts in full.
    if (attributes.print) printBytes += ' print=""'.length + attributes.print.length
    const children: Children = []
    parent.children.push({ name: tag.name as MarkedName, attributes, children })
    if (tag.isAlone) continue
    if (open.push({ name: tag.name, children }) > mostDepth) return
  }
  // `holds` keeps text out of the root.
  return { children: root as MarkedElement[], printBytes }
}

/** Reads a drawing, distinguishing a size limit from bad markup for the drawer. */
export function readMarked(svg: string, own: number): Marked | 'limit' | undefined {
  if (typeof svg !== 'string') return
  const total = 384 * 1024
  if (svg.length > total) return 'limit'
  const bytes = new TextEncoder().encode(svg).length
  if (bytes > total) return 'limit'
  if (!svg.isWellFormed() || forbidden.test(svg)) return
  const scanner = new Scanner(svg)
  const root = readRoot(scanner, own)
  if (!root) return
  const body = readChildren(scanner, own)
  if (!body || !scanner.isDone) return
  if (bytes - body.printBytes > mostBytes) return 'limit'
  return { ...root, children: body.children }
}

/**
 * Reads a marked drawing.
 *
 * @param own - How many colors its author gave, so `own2` with two of them is refused.
 * @returns Nothing for a drawing with anything the form doesn't have.
 */
export function parseMarked(svg: string, own: number): Marked | undefined {
  const drawing = readMarked(svg, own)
  return drawing === 'limit' ? undefined : drawing
}
