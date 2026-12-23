/** The words Relay adds to an ER or class diagram, the same ones for measuring, drawing, checking and describing it. */
import type { End, Row } from './contract.js'

/** What stands at each end of a link between tables. */
export const endWords = {
  one: 'one',
  maybe: 'one or none',
  any: 'any number',
  some: 'at least one',
} as const satisfies Partial<Record<End, string>>

/** What each key means, in the legend and the text version. */
export const keyMeanings: Record<NonNullable<Row['keys']>[number], string> = {
  primary: 'tells them apart',
  foreign: 'points to another table',
  unique: 'no two the same',
}

/** What the two kinds of line between tables mean, in the legend. */
export const lineMeanings = {
  solid: 'one can’t exist without the other',
  dotted: 'each can exist alone',
}

/** How many rows a part draws. */
export const drawnRows = 10
/** What a part says under its last drawn row. */
export const moreRows = (count: number) => `${count} more`

/** What stands after a link's text when it doesn't read down or to the right. A screen reader doesn't get it. */
export const readingArrows = { up: '↑', left: '←' }

type ClassEnd = Extract<End, 'triangle' | 'diamond' | 'hollow-diamond' | 'open' | 'none'>

/**
 * What a link between classes says, by the mark at its end and its line. The words read toward the mark: "Card acts as
 * PaymentMethod". With a mark at both ends there are none, because they can't read both ways.
 */
export const relationWords: Record<ClassEnd, Record<'solid' | 'dotted', string>> = {
  triangle: { solid: 'is a kind of', dotted: 'acts as' },
  diamond: { solid: 'is part of', dotted: 'is part of' },
  'hollow-diamond': { solid: 'belongs to', dotted: 'belongs to' },
  open: { solid: 'knows about', dotted: 'uses' },
  none: { solid: 'is linked to', dotted: 'is related to' },
}

/** Who can use a member. `mark` is drawn in front of it, `meaning` is in the legend and `word` in the text version. */
export const visibilities: Record<NonNullable<Row['visibility']>, { mark: string; meaning: string; word: string }> = {
  public: { mark: '+', meaning: 'anyone can use it', word: 'public' },
  private: { mark: '−', meaning: 'only for itself', word: 'private' },
  protected: { mark: '#', meaning: 'for itself and its kinds', word: 'protected' },
  package: { mark: '~', meaning: 'for code in the same package', word: 'package' },
}

/** What the plate, italics and an underline mean, in the legend. The text version has the last two as well. */
export const memberMeanings = {
  methods: 'what it can do',
  abstract: 'each kind does it its own way',
  static: 'one shared by all',
}
/** The fewest methods a class draws when it has too many rows, or all of them when it has fewer. */
export const fewestMethods = 3
