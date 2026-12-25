/** Chooses a drawer and checks the drawing before it becomes geometry. */
import { oneLine } from '../contract.js'
import type { Geometry, Picture, PictureGeometry, PictureKind, View } from '../contract.js'
import { LayoutError } from '../layout/error.js'
import type { Fit } from '../layout/fit.js'
import { arrangeGitGraph } from './arrange/git-graph.js'
import { arrangeMindmap } from './arrange/mindmap.js'
import { arrangeTimeline } from './arrange/timeline.js'
import { arrangeXyChart } from './arrange/xychart.js'
import type { Column, DrawPicture } from './drawing/contract.js'
import { drawGitGraph } from './git-graph/draw.js'
import { drawMindmap } from './mindmap/draw.js'
import { drawPie } from './pie/draw.js'
import { drawTimeline } from './timeline/draw.js'
import { drawXyChart } from './xychart/draw.js'
import type { Arrange, Arrangement, PictureMode } from './arrangement.js'
import { checkPicture } from './input.js'
import { mostBytes, pictureTypes } from './kinds.js'
import { marked, variables } from './marks.js'
import type { load } from './mermaid.js'
import { heightAt, mostElements, mostPixels, parseMarked, pictureFont, type Marked, type MarkedElement } from './svg.js'

type Mermaid = Awaited<ReturnType<typeof load>>

/** A drawing and its text, before it has a size in the column. */
interface Drawing {
  svg: string
  tree: Marked
}

/** The smallest text anyone has to read, in pixels as it's shown. */
const leastText = 12

const drawers: Partial<Record<PictureKind, DrawPicture>> = {
  pie: drawPie,
  xychart: drawXyChart,
  mindmap: drawMindmap,
  timeline: drawTimeline,
  gitGraph: drawGitGraph,
}
const arranges: Partial<Record<PictureKind, Arrange>> = {
  xychart: arrangeXyChart,
  mindmap: arrangeMindmap,
  timeline: arrangeTimeline,
  gitGraph: arrangeGitGraph,
}

let loading: Promise<Mermaid> | undefined

/**
 * Loads Mermaid once. A load that failed isn't kept, so the next picture tries again. Chromium remembers a failed
 * download as long as its page or worker lives, so a reader starts a new worker when it sees `E_RUNTIME`.
 */
function loaded(): Promise<Mermaid> {
  loading ??= import('./mermaid.js')
    .then(({ load }) => load())
    .catch((cause) => {
      loading = undefined
      throw new LayoutError(
        'The code that draws charts didn’t load.', 'Reload the page, or install Relay again if you use its command.',
        { code: 'E_RUNTIME', cause },
      )
    })
  return loading
}

type Settings = Readonly<Record<string, unknown>>
const isMap = (value: unknown): value is Settings => !!value && typeof value === 'object' && !Array.isArray(value)

/** Joins two parts of a config. What `over` sets wins, inside a map too. */
function merged(under: Settings, over: Settings): Settings {
  const inside = Object.entries(over).map(([name, value]) => {
    const below = under[name]
    return [name, isMap(value) && isMap(below) ? merged(below, value) : value]
  })
  return { ...under, ...Object.fromEntries(inside) }
}

/** Mermaid takes no size in its theme with many digits, and draws 10 px in its place. */
const short = (value: unknown) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value)

/** The config of one call. It has every setting Mermaid gets, because the source can't have any. */
function configOf({ kind, options }: Picture, arrangement: Arrangement, colors: Record<string, unknown>) {
  const type = pictureTypes[kind]
  const chosen = Object.entries({ ...options, ...arrangement.options })
  const isVariable = ([name]: readonly [string, unknown]) => !!type.options[name].variable
  const section = Object.fromEntries(chosen.filter((option) => !isVariable(option)))
  return {
    theme: 'base' as const,
    deterministic: true,
    output: { cssVariables: false, dataAst: false },
    [type.section]: [section, arrangement.config ?? {}].reduce(merged, type.config),
    themeVariables: {
      fontFamily: pictureFont,
      ...colors,
      ...arrangement.sizes,
      ...Object.fromEntries(chosen.filter(isVariable).map(([name, value]) => [name, short(value)])),
    },
  }
}

const tooLarge = (cause?: unknown) =>
  new LayoutError('This drawing is too large.', 'Split the diagram.', { code: 'E_LIMIT', cause })

/** Says what went wrong in Mermaid, and keeps its own error as the cause. */
function drawingError(cause: unknown, kind: PictureKind): LayoutError {
  if (cause instanceof LayoutError) return cause
  if (cause instanceof Error && 'code' in cause && cause.code === 'LIMIT') return tooLarge(cause)
  const message = `Relay couldn’t draw this ${pictureTypes[kind].noun}.`
  return new LayoutError(message, 'Check it in Mermaid, or report this.', { cause })
}

async function draw(mermaid: Mermaid, picture: Picture, arrangement: Arrangement): Promise<Drawing> {
  try {
    const { variables: colors, markers } = variables(picture)
    const config = configOf(picture, arrangement, colors)
    const drawn = await mermaid.render('picture', arrangement.source ?? picture.source, { config })
    const whole = marked(arrangement.adjust?.(drawn.svg) ?? drawn.svg, markers)
    // First, because the parser that `refine` uses refuses a large drawing without saying why.
    if (Math.max(drawn.width, drawn.height) > mostPixels || new TextEncoder().encode(whole).length > mostBytes)
      throw tooLarge()
    const svg = arrangement.refine?.(whole) ?? whole
    const tree = parseMarked(svg, picture.own.length)
    if (!tree) throw new Error('Mermaid drew something a marked drawing can’t have.')
    if (tree.viewBox.width > mostPixels) throw tooLarge()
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
  const height = heightAt(viewBox, width)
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
 * Draws a picture with one of Relay's own drawers, and reads the result back as a page would.
 *
 * @throws {LayoutError} If the drawing is too large, or the drawer failed or wrote something `parseMarked` refuses.
 */
export function relayDrawing(drawer: DrawPicture, picture: Picture, column: Column): Drawing {
  try {
    const { svg, width, height } = drawer(picture, column)
    if (Math.max(width, height) > mostPixels || new TextEncoder().encode(svg).length > mostBytes ||
      (svg.match(/<[a-z]/g)?.length ?? 0) > mostElements + 1) throw tooLarge()
    const tree = parseMarked(svg, picture.own.length)
    if (!tree) throw new Error('The marked drawing reader refused the markup.')
    return { svg, tree }
  } catch (cause) {
    if (cause instanceof LayoutError) throw cause
    throw new LayoutError(`Relay couldn’t draw this ${pictureTypes[picture.kind].noun}.`, 'Report this.', { cause })
  }
}

async function mermaidDrawing(picture: Picture, { mode, width }: Column): Promise<Drawing> {
  const mermaid = await loaded()
  let drawing: Drawing | undefined
  for (const arrangement of arranges[picture.kind]!(picture, mode, width)) {
    drawing = await draw(mermaid, picture, arrangement)
    if (isReadable(drawing.tree, width)) break
  }
  return drawing!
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
  const drawer = drawers[picture.kind]
  const column = { width, mode }
  const drawing = drawer ? relayDrawing(drawer, picture, column) : await mermaidDrawing(picture, column)
  const geometry = geometryOf(part, drawing, drawer ? drawing.tree.viewBox.width : width)
  return { geometry, fit: geometry.width > width ? { kind: 'wide', width: geometry.width } : { kind: 'fits' } }
}
