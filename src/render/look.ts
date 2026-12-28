/** Turns the choices of a theme into the numbers a drawing uses. DESIGN.md has the reasons for Relay's own. */
import { dark, light } from '../color/ink.js'
import type { Diagram, Geometry } from '../contract.js'
import type { Look, PrintName } from '../theme/look.js'
import type { fit } from './link-room.js'
import type { grid } from './paper.js'
import type { onPrint } from './print-ink.js'
import type { Ground, Print } from './print.js'
import { offset } from './prints/offset.js'

type Corners = Record<'part' | 'area' | 'sample' | 'row', number>
/** An outline is heavier the more it says. A group's is left out at 1 px, which is what SVG draws. */
type Lines = Record<'rest' | 'current' | 'opens' | 'held' | 'critical', number> & { area?: number }
/** `turn` is a radius. `head` scales the mark at an end, which has 12 px before a link's first turn. */
export type Links = Record<'rest' | 'main' | 'active' | 'held' | 'turn' | 'head', number>

/** The numbers of every choice. */
export interface Sizes {
  /** Only a print with more than one color behind its words needs this. */
  onPrint?: typeof onPrint
  /** Relay's own links are thin enough for every drawing. A theme's may not be. */
  fit?: typeof fit
  grid?: typeof grid
  corners: Record<Look['corners'], Corners>
  line: Record<Look['line'], Lines>
  links: Record<Look['links'], Links>
  /** A font of ours has a name of our own, so a copy on the reader's computer at another size is never used. */
  font: Record<Look['font'], string>
}

/** What can draw a diagram that has a look. Relay's own needs none of it. */
export interface Prints {
  sizes?: Sizes
  print: Partial<Record<PrintName, Print>>
}

/** The look of one drawing, ready to draw with. */
export interface DrawnLook {
  onPrint?: typeof onPrint
  print: Print
  ground: Ground
  corner: Corners
  line: Lines
  link: Links
  /** A `font-family` that's safe inside a double-quoted attribute. */
  font: string
  /** Draws the lines of squared paper, when the look has them. */
  grid?: typeof grid
}

/** Relay's own numbers, in the bundle of every page. */
const own: Omit<DrawnLook, 'ground'> = {
  print: offset,
  corner: { part: 4, area: 7, sample: 3, row: 2 },
  line: { rest: 1.25, current: 1.75, opens: 2, held: 2.3, critical: 3 },
  link: { rest: 1.5, main: 2, active: 2.5, held: 3, turn: 10, head: 1 },
  font: 'system-ui, sans-serif',
}

/**
 * Returns what a view is drawn with.
 *
 * @param geometry - The layout whose links have to fit. Without one they keep the theme's weights.
 * @throws {Error} When the page hasn't loaded the view's print.
 */
export function lookOf(
  { look, palette = { light, dark } }: Diagram, mode: Ground['mode'], prints: Prints, geometry?: Geometry,
): DrawnLook {
  const ground = { palette, mode }
  if (!look) return { ...own, ground }
  const print = prints.print[look.print]
  const { sizes } = prints
  if (!print || !sizes) throw new Error(`The ${look.print} print isn’t loaded.`)
  const links = sizes.links[look.links]
  const link = { ...links, turn: print.turn ?? links.turn, head: Math.min(links.head, print.head ?? links.head) }
  return {
    print,
    onPrint: sizes.onPrint,
    ground,
    corner: sizes.corners[look.corners],
    line: sizes.line[look.line],
    link: geometry && sizes.fit ? sizes.fit(geometry, link) : link,
    font: sizes.font[look.font],
    grid: look.paper === 'grid' ? sizes.grid : undefined,
  }
}
