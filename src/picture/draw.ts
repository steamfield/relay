/** Lets Mermaid draw a picture, in the first arrangement whose text can be read in the column. */
import { oneLine } from '../contract.js'
import type { Geometry, Picture, PictureGeometry, PictureKind, View } from '../contract.js'
import { LayoutError } from '../layout/error.js'
import type { Fit } from '../layout/fit.js'
import { checkPicture } from './input.js'
import { mostBytes, pictureTypes } from './kinds.js'
import { marked, variables } from './marks.js'
import type { load } from './mermaid.js'
import { mostPixels, parseMarked, pictureFont, type Marked, type MarkedElement } from './svg.js'

/** A phone gets an arrangement of its own. An article as narrow as a phone keeps the one its author chose. */
export type PictureMode = 'wide' | 'phone'

type Mermaid = Awaited<ReturnType<typeof load>>

/** One way to draw a picture. What it sets wins over the author's options. */
interface Arrangement {
  options: Picture['options']
  /** Mermaid's theme variables for the sizes of text. */
  sizes: Record<string, number>
}

/** A drawing and its text, before it has a size in the column. */
interface Drawing {
  svg: string
  tree: Marked
}

/** The smallest text anyone has to read, in pixels as it's shown. */
const leastText = 12

const pieWith = (size: number, options: Picture['options'] = {}): Arrangement => ({
  options,
  sizes: { pieSectionTextSize: size, pieLegendTextSize: size },
})
const legendBelow = { legendPosition: 'bottom' }

/** The arrangements of each type, in the order they are tried. */
const arrangements: Partial<Record<PictureKind, (picture: Picture, mode: PictureMode) => Arrangement[]>> = {
  pie({ options }, mode) {
    if (mode === 'phone') return [18, 20, 22].map((size) => pieWith(size, legendBelow))
    const asWritten = pieWith(17)
    return options.legendPosition ? [asWritten] : [asWritten, pieWith(17, legendBelow)]
  },
}

let loading: Promise<Mermaid> | undefined

/** Loads Mermaid once. A load that failed isn't kept, so the next picture tries again. */
function loaded(): Promise<Mermaid> {
  loading ??= import('./mermaid.js')
    .then(({ load }) => load())
    .catch((cause) => {
      loading = undefined
      throw new LayoutError('The code that draws charts didn’t load.', 'Try again.', { cause })
    })
  return loading
}

/** The config of one call. It has every setting Mermaid gets, because the source can't have any. */
function configOf({ kind, options }: Picture, arrangement: Arrangement, colors: Record<string, unknown>) {
  const type = pictureTypes[kind]!
  const chosen = Object.entries({ ...options, ...arrangement.options })
  const isVariable = ([name]: [string, unknown]) => !!type.options[name].variable
  return {
    theme: 'base' as const,
    deterministic: true,
    output: { cssVariables: false, dataAst: false },
    [type.section]: Object.fromEntries(chosen.filter((option) => !isVariable(option))),
    themeVariables: {
      fontFamily: pictureFont,
      ...colors,
      ...arrangement.sizes,
      ...Object.fromEntries(chosen.filter(isVariable)),
    },
  }
}

const tooLarge = (cause?: unknown) =>
  new LayoutError('This drawing is too large.', 'Split the diagram.', { code: 'E_LIMIT', cause })

/** Says what went wrong in Mermaid, and keeps its own error as the cause. */
function drawingError(cause: unknown, kind: PictureKind): LayoutError {
  if (cause instanceof LayoutError) return cause
  if (cause instanceof Error && 'code' in cause && cause.code === 'LIMIT') return tooLarge(cause)
  const message = `Relay couldn’t draw this ${pictureTypes[kind]!.noun}.`
  return new LayoutError(message, 'Check it in Mermaid, or report this.', { cause })
}

const percentage = /<text [^>]*font-size="([\d.]+)" x="([-\d.]+)" y="([-\d.]+)" text-anchor="middle">([\d.]+%)<\/text>/g

/**
 * Drops the percentage of a slice that would cover the one of a larger slice. Mermaid writes them all in the
 * middle of their slices, however thin those are. The legend and the table still say every value.
 */
function withoutOverlaps(svg: string): string {
  const kept: { x: number; y: number; w: number; h: number }[] = []
  const covered = new Set<number>()
  const found = [...svg.matchAll(percentage)].sort((a, b) => parseFloat(b[4]) - parseFloat(a[4]) || a.index - b.index)
  for (const { index, 1: size, 2: x, 3: y, 4: words } of found) {
    const box = { x: +x, y: +y, w: words.length * +size * 0.68, h: +size }
    if (kept.some((other) => Math.abs(other.x - box.x) < (other.w + box.w) / 2 && Math.abs(other.y - box.y) < box.h))
      covered.add(index)
    else kept.push(box)
  }
  return svg.replace(percentage, (text, ...rest) => (covered.has(rest[4]) ? '' : text))
}

async function draw(mermaid: Mermaid, picture: Picture, arrangement: Arrangement): Promise<Drawing> {
  try {
    const { variables: colors, markers } = variables(picture.kind, picture.own)
    const config = configOf(picture, arrangement, colors)
    const drawn = await mermaid.render('picture', picture.source, { config })
    const whole = marked(drawn.svg, markers)
    const svg = picture.kind === 'pie' ? withoutOverlaps(whole) : whole
    if (Math.max(drawn.width, drawn.height) > mostPixels || new TextEncoder().encode(svg).length > mostBytes)
      throw tooLarge()
    const tree = parseMarked(svg, picture.own.length)
    if (!tree) throw new Error('Mermaid drew something a marked drawing can’t have.')
    return { svg, tree }
  } catch (cause) {
    throw drawingError(cause, picture.kind)
  }
}

/** The smallest font size anywhere in a drawing, its root included, before it's scaled. */
function smallestText({ attributes, children }: Marked | MarkedElement): number {
  const inside = children.map((child) => (typeof child === 'string' ? Infinity : smallestText(child)))
  return Math.min(Number(attributes['font-size'] ?? Infinity), ...inside)
}

/** Whether all text is large enough in a drawing that's shown this wide. */
const isReadable = (tree: Marked, width: number) =>
  smallestText(tree) * Math.min(1, width / tree.viewBox.width) >= leastText

/** Whether a drawing that was made for a wide column can be read as it is on a phone, where it scrolls. */
export function canBorrow({ svg, width }: PictureGeometry, { own }: Picture): boolean {
  const tree = parseMarked(svg, own.length)
  return !!tree && isReadable(tree, width)
}

/** Shrinks a drawing to the column when its text stays readable, and otherwise shows it at its own size. */
function geometryOf({ id, label }: View['nodes'][number], { svg, tree }: Drawing, column: number): Geometry {
  const { viewBox } = tree
  const scale = isReadable(tree, column) ? Math.min(1, column / viewBox.width) : 1
  const width = Math.max(1, Math.round(viewBox.width * scale))
  const height = Math.max(1, Math.round(viewBox.height * scale))
  const text = { titleY: 0, lines: [oneLine(label)], subtitle: [], detailY: 0, details: [], rows: [] }
  return {
    width,
    height,
    solves: 0,
    boxes: [{ id, x: 0, y: 0, w: width, h: height, ...text }],
    groups: [],
    routes: [],
    picture: { svg, width, height },
  }
}

/**
 * Draws a picture as it is now. The caller can change its view while Mermaid works.
 *
 * @throws {LayoutError} If the picture isn't valid, Mermaid can't draw it, or what it drew is too large.
 */
export async function layoutPicture(
  view: View,
  width: number,
  mode: PictureMode,
): Promise<{ geometry: Geometry; fit: Fit }> {
  const picture = checkPicture(view.picture!)
  const part = { ...view.nodes[0] }
  const mermaid = await loaded()
  let drawing: Drawing | undefined
  for (const arrangement of arrangements[picture.kind]!(picture, mode)) {
    drawing = await draw(mermaid, picture, arrangement)
    if (isReadable(drawing.tree, width)) break
  }
  const geometry = geometryOf(part, drawing!, width)
  return { geometry, fit: geometry.width > width ? { kind: 'wide', width: geometry.width } : { kind: 'fits' } }
}
