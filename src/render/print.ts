/** What a theme's print has to do: draw one shape in its color, on a map or in a chart. Only types. */
import type { Palette } from '../color/ink.js'
import type { MarkedElement } from '../picture/svg.js'
import type { Color } from './plates.js'

/** What a drawing is on: the palette in both modes, and the mode that is drawn. */
export interface Ground {
  palette: Palette
  mode: 'light' | 'dark'
}

type Tag = 'rect' | 'path' | 'circle'

/** A line inside the outline that belongs to the shape. */
export interface Inner {
  /** The lid of a store or the fold of a note, or a whole second outline. */
  kind: 'lid' | 'outline'
  tag: Tag
  geometry: string
  /** It has the dashes of the outline too. */
  dashed?: boolean
}

/** A shape a theme draws: a part, a group, a bar in a plan, a sample in the legend. */
export interface Shape {
  tag: Tag
  /** The attributes that place it, without a `transform`, so a print can move a copy. Its corners are already the theme's. */
  geometry: string
  /** Its bounds in the same coordinates as `geometry`. */
  box: { x: number; y: number; w: number; h: number }
  /** What it is. `small` is a participant or a state label, 40 px high or less. */
  size: 'part' | 'area' | 'small' | 'sample' | 'bar'
  /** How far Relay's own print moves the color, in pixels. */
  by: number
  /** The job's color, or the author's fill. A shape without one is plain. */
  color?: Color
  /** The color is the author's, so it is one flat color behind the words in every theme. */
  authored?: boolean
  /** What the shape hides what's behind it with. A group has none. */
  face?: Color
  /** `weight` is left out for the 1 px line of a group. `extra` is attributes such as dashes, written as they are. */
  line: { color: Color; weight?: number; dash?: string; extra?: string }
  /** Keeps the face clear of the color, as in a story and on a plate. */
  edge?: boolean
  /** It's where something is now. Its line is the action color, and so is the color of a part or a state. */
  current?: boolean
  inner?: Inner
}

/**
 * One layer of a printed shape in a chart. A chart draws all its faces before its first outline.
 *
 * A tag of a Git graph has only a `line` layer, which carries its fill too. The signs inside a mark, such as the
 * cross of a reverted commit, aren't printed.
 */
export interface ChartLayer {
  layer: 'face' | 'color' | 'line'
  /** A plate says how much of its fill it shows, and a bar which way it grows. Every layer of a shape has the same. */
  kind: 'plate' | 'plate-edge' | 'plate-dark' | 'area' | 'dot' | 'bar-up' | 'bar-side' | 'slice' | 'track' | 'sample'
  color: Color
  authored: boolean
  /** The element as Relay's own print has it. The face of a bar has its whole length, even when its color has none. */
  element: MarkedElement
  /** Writes the element with other attributes. One that is undefined is left out. */
  write(attributes?: Record<string, string | number | undefined>, paint?: { fill?: Color; stroke?: Color }): string
}

/** Draws every shape of one theme. It never uses an ID: two copies of a drawing can be on one page. */
export interface Print {
  /** The radius of a turn in a link, when it isn't the one of the theme's links. */
  turn?: number
  /** The largest scale of the mark at an end, for a print that leaves a short link less to be seen by. */
  head?: number
  /** The whole shape from the bottom up. Exactly one element has the class `face`, unless it has no face. */
  draw(shape: Shape, on: Ground): string
  layer(layer: ChartLayer, on: Ground): string
  /** What the words on a job's color have to be read against. Left out when the color is all there is behind them. */
  behind?(color: Color, face: Color, on: Ground): Color[]
  /** What the words in a group lie on, which hides the lines behind them. Left out when the ground is flat. */
  patch?(color: Color, on: Ground): Color
  /** How far it reaches below and to the right of the outline, where a link meets it. */
  reach(by: number): number
  /**
   * Values for the frames that CSS draws, by variable: `--relay-frame-line`, `--relay-frame-radius`,
   * `--relay-frame-inset` and `--relay-frame-fill` for a folded section of a plan, and `--relay-name-line` and
   * `--relay-name-radius` for the pinned names of a sequence. The ones left out follow the corners and the
   * lines of the look.
   * A color is one of the page's variables, so it follows the mode.
   */
  frame(): Record<string, string>
}
