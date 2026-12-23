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
