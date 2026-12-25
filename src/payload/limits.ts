/** How much one published diagram can hold. Its `type` decides, so no type gets the limits of another. */
export interface Limits {
  parts: number
  /** How many of the parts are notes and marks, which have a limit of their own. */
  marks?: number
  links: number
  groups: number
  /** Lines of text on one link. */
  labelLines: number
  /** Code points on one link, before wrapping. */
  linkText: number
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
  /** Messages or moves that leave together, in one phase. */
  sends: number
  /** Parts in a checkpoint, marks included. */
  checkpoint: number
  /** Characters in the caption of a step someone wrote. */
  caption: number
  /** The same for a step made from messages, which joins what each of them says. */
  madeCaption: number
  /** The whole story in milliseconds. */
  length: number
}

/** How many changes of state and ownership can land together. */
export const mostWrites = 48

/** How many levels of groups a diagram can have, the outermost included. */
export const groupLevels = 4

/** A story keeps a checkpoint for every part at every step. */
export const storyGraph = { parts: 24, links: 40, groups: 6 }

/** A flowchart without steps can hold more. The published index also uses these bounds. */
export const stillGraph = { parts: 60, links: 100, groups: 16 }

/** Most names and link labels, in Unicode code points. */
export const shortLabel = 80
/** Flowchart part names and sequence messages can carry longer explanations. */
export const longLabel = 300

/** Used when a view has no `type`. */
export const flowchartLimits: Limits = {
  ...stillGraph,
  labelLines: 5,
  linkText: shortLabel,
  unnamedGroups: false,
  nestedGroups: true,
  story: { steps: 40, phases: 4, sends: 6, checkpoint: 24, caption: 140, madeCaption: 140, length: 600_000 },
}

/** Six simultaneous messages, including “ to ”, “: ” and “. ” between sentences. */
const parallel = 6
const madeCaption = parallel * (2 * shortLabel + longLabel + 8) - 1

/** Participants, messages and boxes. A message can wrap to one character on each line. */
export const sequenceLimits: Limits = {
  parts: 12,
  links: 60,
  groups: 12,
  labelLines: longLabel,
  linkText: longLabel,
  unnamedGroups: true,
  nestedGroups: false,
  // Eight messages in a row, after one phase for the states written before the first.
  story: { steps: 60, phases: 9, sends: parallel, checkpoint: 24, caption: 140, madeCaption, length: 900_000 },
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
  labelLines: shortLabel,
  linkText: shortLabel,
  unnamedGroups: false,
  nestedGroups: true,
  story: { ...flowchartLimits.story, steps: 0 },
}

/** An ER diagram never plays. A link's text or a table's name can wrap to a character on each line. */
export const erLimits: Limits = {
  parts: 30,
  links: 60,
  groups: 16,
  labelLines: shortLabel,
  linkText: shortLabel,
  unnamedGroups: false,
  nestedGroups: true,
  story: { ...flowchartLimits.story, steps: 0 },
}
const classes = 30
/** A class diagram never plays. Classes share an array with notes and lollipops, which `marks` limits together. */
export const classLimits = { ...erLimits, classes, marks, parts: classes + marks }
/** Fields in one table, or fields and methods in one class. */
export const mostRows = 40

/** Tasks, what they wait for, and sections. A Gantt chart never plays. */
export const ganttLimits: Limits = { ...erLimits, parts: 60, links: 100, groups: 12, nestedGroups: false }

/** A picture is one part that nobody wrote. What's drawn in it has limits of its own, in `picture/kinds.ts`. */
export const pictureLimits: Limits = { ...ganttLimits, parts: 1, links: 0, groups: 0 }

/** A story in a state diagram, which can hold less. An author writes four phases, and Relay adds up to eight. */
export const stateStoryLimits = {
  ...stateLimits,
  states: storyGraph.parts,
  marks: 16,
  parts: storyGraph.parts + 16,
  links: storyGraph.links,
  groups: storyGraph.groups,
  story: { ...flowchartLimits.story, phases: 12, sends: 12, checkpoint: storyGraph.parts + 16 },
}
