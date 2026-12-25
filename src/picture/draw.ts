/** Chooses a drawer and checks the drawing before it becomes geometry. */
import { oneLine } from '../contract.js'
import type { Geometry, Picture, PictureGeometry, PictureKind, View } from '../contract.js'
import { LayoutError } from '../layout/error.js'
import type { Fit } from '../layout/fit.js'
import type { Column, DrawPicture, PictureMode } from './drawing/contract.js'
import { drawGitGraph } from './git-graph/draw.js'
import { drawMindmap } from './mindmap/draw.js'
import { drawPie } from './pie/draw.js'
import { drawTimeline } from './timeline/draw.js'
import { drawXyChart } from './xychart/draw.js'
import { checkPicture } from './input.js'
import { mostBytes, pictureTypes } from './kinds.js'
import { mostElements, mostPixels, parseMarked, type Marked, type MarkedElement } from './svg.js'

/** A drawing and its text, before it has a size in the column. */
interface Drawing {
  svg: string
  tree: Marked
}

const drawers: Record<PictureKind, DrawPicture> = {
  pie: drawPie,
  xychart: drawXyChart,
  mindmap: drawMindmap,
  timeline: drawTimeline,
  gitGraph: drawGitGraph,
}

const tooLarge = () =>
  new LayoutError('This drawing is too large.', 'Split the diagram.', { code: 'E_LIMIT' })

function smallestText({ attributes, children }: Marked | MarkedElement): number {
  const inside = children.map(child => typeof child === 'string' ? Infinity : smallestText(child))
  return Math.min(Number(attributes['font-size'] ?? Infinity), ...inside)
}

/** Whether the wide drawing can scroll on a phone with all its words at 12 px or more. */
export function canBorrow({ svg }: PictureGeometry, { own }: Picture): boolean {
  const tree = parseMarked(svg, own.length)
  return !!tree && smallestText(tree) >= 12
}

/** Places the drawing at its own size, scrolling when the column is narrower. */
function geometryOf({ id, label }: View['nodes'][number], { svg, tree }: Drawing): Geometry {
  const { width, height } = tree.viewBox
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

/** Draws a checked picture at the size its labels need. */
export function layoutPicture(view: View, width: number, mode: PictureMode): { geometry: Geometry; fit: Fit } {
  const picture = checkPicture(view.picture!)
  const drawing = relayDrawing(drawers[picture.kind], picture, { width, mode })
  const geometry = geometryOf(view.nodes[0], drawing)
  return { geometry, fit: geometry.width > width ? { kind: 'wide', width: geometry.width } : { kind: 'fits' } }
}
