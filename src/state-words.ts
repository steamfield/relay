/** The words Relay adds to a state diagram, the same ones for measuring, drawing, checking and describing it. */
import type { Group, Mark } from './contract.js'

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
