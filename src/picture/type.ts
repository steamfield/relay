/** The shape of what Relay knows about one type, and the pieces its tables share. The tables are in `types/`. */
import type { ColorUse } from '../contract.js'

/** One of Mermaid's color variables. Mermaid gets a marker color for it, and the drawing gets a role. */
export interface Variable {
  /** Mermaid's name for it. */
  name: string
  /** The map of the theme's variables it's in, when it isn't at the top. An author writes it there too. */
  within?: 'xyChart'
  /** How many times Mermaid wants it, for a variable that is a list. */
  repeat?: number
  /** The role where Mermaid fills with it. */
  fill: string
  /** The role where Mermaid draws a line with it, when that is another one. */
  stroke?: string
  /** What an author's color does here. Without it Relay ignores the author's. */
  use?: ColorUse
  /** The author's name for it, when Mermaid works this one out from another. */
  from?: string
  /** Only for words. The role behind them. When the author colors that too, the words follow it. */
  on?: string
  /** Mermaid also writes words in this color, so an author's needs the contrast of text there. */
  words?: true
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
  /** What Mermaid gets in this type's part of the config, in every drawing. An arrangement can add to it. */
  config: Readonly<Record<string, unknown>>
  /** Theme variables that are the same in every drawing. */
  fixed: Readonly<Record<string, string | number | boolean>>
  /** What an author can set. */
  options: Readonly<Record<string, OptionRule>>
  /** The most of each thing, by its name in a sentence. */
  limits: Readonly<Record<string, number>>
}

/** The numbers from 1 up to this one, for variables that differ only in their number. */
export const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1)

/** Words on a color its author can change. They are ink, or whatever reads there. */
export const wordsOn = (name: string, ground: string) => ({ name, fill: 'on-' + ground, use: 'text', on: ground }) as const

export const flag = { type: 'flag' } as const
