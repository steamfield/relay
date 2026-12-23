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
}

/** How many levels of groups a diagram can have, the outermost included. */
export const groupLevels = 4

/** Used when a view has no `type`. */
export const flowchartLimits: Limits = {
  parts: 24,
  links: 40,
  groups: 6,
  labelLines: 5,
  unnamedGroups: false,
  nestedGroups: true,
}

/** Participants, messages and boxes. A message of 80 characters can wrap to one on each line. */
export const sequenceLimits: Limits = {
  parts: 12,
  links: 60,
  groups: 12,
  labelLines: 80,
  unnamedGroups: true,
  nestedGroups: false,
}
