/** The words Relay adds to a state diagram, the same ones for measuring, drawing, checking and describing it. */
import type { Group, Mark, Point, Rect } from './contract.js'

/** What each mark is called for someone who can't see it. It's never drawn. */
export const markNames: Record<Mark, string> = {
  start: 'Start',
  end: 'End',
  choice: 'Choice',
  fork: 'Split',
  join: 'Join',
}

/** What each mark means, in the legend. */
export const markMeanings: Record<Mark, string> = {
  start: 'starts here',
  end: 'ends here',
  choice: 'one or the other',
  fork: 'all of them start',
  join: 'waits for all of them',
}

/** The heading of one of several things that go on at once. It counts from one. */
export const regionLabel = ({ index, count }: NonNullable<Group['region']>) => `Together, ${index} of ${count}`

/** What a join says while something waits at it. */
export const arrivedText = ({ here, of }: { here: number; of: number }) => `${here} of ${of} here`

/** How far left of the middle of a standing bar its count starts. */
export const beforeCount = 39

/**
 * Where the words of a join start, as the left end of their baseline, dot included. They are under a bar that
 * stands, and to the right of one that lies. A layout keeps 95 px for "1 of 2 here", from 12 px above the
 * baseline to 4 under it.
 */
export const arrivedAt = ({ x, y, w, h }: Omit<Rect, 'id'>): Point =>
  h > w ? { x: x + w / 2 - beforeCount, y: y + h + 20 } : { x: x + w + 8, y: y + h / 2 + 4 }
