/** How much one published diagram can hold. Its `type` decides, so no type gets the limits of another. */
export interface Limits {
  parts: number
  links: number
  groups: number
  /** Lines of text on one link. */
  labelLines: number
  /** Whether a group can have an empty name. */
  unnamedGroups: boolean
  /** Whether a group can hold groups and have a direction of its own. */
  nestedGroups: boolean
  story: StoryLimits
}
/** How long a story can be, and how much can happen in one step. */
export interface StoryLimits {
  steps: number
  /** Phases one after another in a step. */
  phases: number
  /** Characters in the caption of a step someone wrote. */
  caption: number
  /** The same for a step made from messages, which joins what each of them says. */
  madeCaption: number
  /** The whole story in milliseconds. */
  length: number
}

/** What can happen in one phase. */
export const phaseLimits = { transfers: 6, writes: 48 }

/** How many levels of groups a diagram can have, the outermost included. */
export const groupLevels = 4

/** A story keeps a checkpoint for every part at every step. */
export const storyGraph = { parts: 24, links: 40, groups: 6 }

/** A flowchart without steps can hold more. The published index also uses these bounds. */
export const stillGraph = { parts: 60, links: 100, groups: 16 }

/** Used when a view has no `type`. */
export const flowchartLimits: Limits = {
  ...stillGraph,
  labelLines: 5,
  unnamedGroups: false,
  nestedGroups: true,
  story: { steps: 40, phases: 4, caption: 140, madeCaption: 140, length: 600_000 },
}

/** Participants, messages and boxes. A message of 80 characters can wrap to one on each line. */
export const sequenceLimits: Limits = {
  parts: 12,
  links: 60,
  groups: 12,
  labelLines: 80,
  unnamedGroups: true,
  nestedGroups: false,
  // Eight messages in a row, after one phase for the states written before the first.
  story: { steps: 60, phases: 9, caption: 140, madeCaption: 1600, length: 900_000 },
}

const states = 30
const marks = 20
/** States and marks share an array, with a separate limit for each. A still has no steps. */
export const stateLimits = {
  states,
  marks,
  parts: states + marks,
  links: 60,
  groups: 16,
  labelLines: 80,
  unnamedGroups: false,
  nestedGroups: true,
  story: { ...flowchartLimits.story, steps: 0 },
}
