/** The inks one drawing uses, for one mode. Each keeps its token, so a page can follow the theme and the team. */
import type { Ink, Token } from './ink.js'

/** A color to draw with, and the token it came from. */
export interface Color {
  value: string
  token: Token
}
type Slot =
  | 'face'
  | 'outside'
  | 'tint'
  | 'hatch'
  | 'stroke'
  | 'ink'
  | 'muted'
  | 'action'
  | 'done'
  | 'failed'
  | 'waiting'
/** The colors of a part and of everything printed on it. */
export type Surface = Record<Slot, Color>
/** The three surfaces of a drawing. The ordinary one also has every color used outside a part. */
export interface Plates {
  ordinary: Record<Token, Color>
  /** A gateway or a status board. */
  plate: Surface
  /** A part or a row that waits. */
  waiting: Surface
}

const plateTokens: Record<Slot, Token> = {
  face: 'plate',
  outside: 'plateOutside',
  tint: 'plate',
  hatch: 'plateHatch',
  stroke: 'plateStroke',
  ink: 'onPlate',
  muted: 'plateMuted',
  action: 'plateAction',
  done: 'plateDone',
  failed: 'plateFailed',
  waiting: 'plateWaiting',
}
// Amber already says what matters, so an outside part keeps it and every mark on it is dark.
const waitingTokens: Record<Slot, Token> = {
  face: 'waiting',
  outside: 'waiting',
  tint: 'waiting',
  hatch: 'waitingHatch',
  stroke: 'waitingStroke',
  ink: 'onWaiting',
  muted: 'waitingMuted',
  action: 'onWaiting',
  done: 'onWaiting',
  failed: 'onWaiting',
  waiting: 'onWaiting',
}

/** Returns the surfaces of a drawing in one mode of a palette. */
export function platesFor(ink: Ink): Plates {
  const ordinary = Object.fromEntries(
    Object.entries(ink).map(([token, value]) => [token, { value, token }]),
  ) as Plates['ordinary']
  const surface = (tokens: Record<Slot, Token>) =>
    Object.fromEntries(Object.entries(tokens).map(([slot, token]) => [slot, ordinary[token]])) as Surface
  return { ordinary, plate: surface(plateTokens), waiting: surface(waitingTokens) }
}

/** Writes a fill as a fixed color, for a file with no stylesheet, and as a token, for a page with one. */
export const fill = ({ value, token }: Color) => `fill="${value}" data-fill="${token}"`

/** Writes a stroke the way `fill` writes a fill. */
export const stroke = ({ value, token }: Color) => `stroke="${value}" data-stroke="${token}"`
