/** What Relay knows about each type Mermaid draws: its words, its colors, its options and its limits. Only data. */
import type { ColorUse, PictureKind, PictureName } from '../contract.js'

/** What a reader sees on a part that opens one. "XY" means nothing to most people, so that one is a chart. */
export const pictureNames: Record<PictureKind, PictureName> = {
  pie: 'Pie chart',
  xychart: 'Chart',
  mindmap: 'Mindmap',
  timeline: 'Timeline',
  gitGraph: 'Git graph',
}

/** One of Mermaid's color variables. Mermaid gets a marker color for it, and the drawing gets a role. */
export interface Variable {
  /** Mermaid's name for it. */
  name: string
  /** The role where Mermaid fills with it. */
  fill: string
  /** The role where Mermaid draws a line with it, when that is another one. */
  stroke?: string
  /** What an author's color does here. Without it Relay ignores the author's. */
  use?: ColorUse
  /** The author's name for it, when Mermaid works this one out from another. */
  from?: string
  /** Only for a `text`. The role behind the words. */
  on?: string
}

/** What an option can be. `variable` is there when Mermaid has it among the theme's variables. */
export type OptionRule = { variable?: true } & (
  | { type: 'number'; min: number; max: number }
  | { type: 'flag' }
  | { type: 'text'; most: number }
  | { type: 'choice'; choices: readonly string[] }
)

/** One type Mermaid draws. */
export interface PictureType {
  /** In a sentence: "This pie chart has no slices." */
  noun: string
  /** What Mermaid calls its part of the config. */
  section: string
  /**
   * In this order. An author's color is `own0` when it's the first in the list that the author gave, and
   * variables with the same `from` share one.
   */
  variables: readonly Variable[]
  /** Theme variables that are the same in every drawing. */
  fixed: Readonly<Record<string, string | number | boolean>>
  /** What an author can set. */
  options: Readonly<Record<string, OptionRule>>
  /** The most of each thing, by its name in a sentence. */
  limits: Readonly<Record<string, number>>
}

const twelve = Array.from({ length: 12 }, (_, i) => i + 1)
const edge = { fill: 'stroke', use: 'line', from: 'pieStrokeColor' } as const

const pie: PictureType = {
  noun: 'pie chart',
  section: 'pie',
  variables: [
    ...twelve.map((n) => ({ name: 'pie' + n, fill: 'fill' + n, stroke: 'stroke', use: 'ground' }) as const),
    { name: 'pieStrokeColor', fill: 'stroke', use: 'line' },
    ...twelve.map((n) => ({ name: 'pieStroke' + n, ...edge })),
    { name: 'pieEmptyStrokeColor', ...edge },
    { name: 'pieOuterStrokeColor', fill: 'stroke', use: 'line' },
    { name: 'pieLegendTextColor', fill: 'heading', use: 'text', on: 'paper' },
    { name: 'pieSectionTextColor', fill: 'ink' },
    { name: 'pieTitleTextColor', fill: 'ink' },
  ],
  fixed: { pieOpacity: 1, pieStrokeWidth: 1.25, pieLegendStrokeWidth: 1.25, pieOuterStrokeWidth: 0 },
  options: {
    textPosition: { type: 'number', min: 0, max: 1 },
    donutHole: { type: 'number', min: 0, max: 0.9 },
    highlightSlice: { type: 'text', most: 80 },
    legendPosition: { type: 'choice', choices: ['top', 'bottom', 'left', 'right', 'center'] },
    pieStrokeWidth: { type: 'number', min: 0, max: 12, variable: true },
    pieOuterStrokeWidth: { type: 'number', min: 0, max: 12, variable: true },
  },
  limits: { slices: 24 },
}

/** The types Relay draws so far. A kind without a row is refused. */
export const pictureTypes: Partial<Record<PictureKind, PictureType>> = { pie }

/** The most bytes a marked drawing can have, as UTF-8. */
export const mostBytes = 256 * 1024
