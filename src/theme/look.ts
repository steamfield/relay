/** What a theme can choose about how a diagram looks, apart from its colors. Only data. */

/** The values each choice can have. A published page is checked against these too. */
export const lookValues = {
  print: ['offset', 'halftone', 'inline', 'outline', 'side'],
  corners: ['square', 'small', 'soft'],
  line: ['fine', 'regular', 'heavy'],
  links: ['fine', 'regular', 'heavy', 'track'],
  paper: ['plain', 'grid'],
  font: ['system', 'bitter', 'rubik'],
} as const

/** How a diagram is drawn. None of it moves a part, a link or a word. */
export type Look = { [K in keyof typeof lookValues]: (typeof lookValues)[K][number] }

/** The way a job's color is put on a part. */
export type PrintName = Look['print']

/** Relay's own look. A diagram that has it leaves `look` out. */
export const switchboard: Look = {
  print: 'offset', corners: 'small', line: 'regular', links: 'regular', paper: 'plain', font: 'system',
}
