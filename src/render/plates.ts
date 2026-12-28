/** The inks one drawing uses, for one mode. Each keeps its token, so a page can follow the mode and the team. */
import type { Shade } from '../contract.js'
import type { Token } from '../color/ink.js'
import type { DrawnLook } from './look.js'

/** A color to draw with, and the token it came from. */
export interface Color {
  value: string
  token: Token | 'own' | 'quiet' | 'shade'
  mode: keyof Shade
  shade?: Shade
}
/** The color of a role, in the mode that is drawn. */
export type ColorOf = (role: string) => Color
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
  /** How this drawing's theme draws. */
  look: DrawnLook
  ordinary: Record<Token, Color>
  /** A gateway or a status board. */
  plate: Surface
  /** A part or a row that waits. */
  waiting: Surface
}
/** The surface a part is on. */
export type SurfaceName = Exclude<keyof Plates, 'look'>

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

/** Returns the surfaces of a drawing in the mode and the palette of its look. */
export function platesFor(look: DrawnLook): Plates {
  const { palette, mode } = look.ground
  const ordinary = Object.fromEntries(
    Object.entries(palette[mode]).map(([token, value]) => [token, { value, token, mode }]),
  ) as Plates['ordinary']
  const surface = (tokens: Record<Slot, Token>) =>
    Object.fromEntries(Object.entries(tokens).map(([slot, token]) => [slot, ordinary[token]])) as Surface
  return { look, ordinary, plate: surface(plateTokens), waiting: surface(waitingTokens) }
}

/** Uses the author's shade in the same mode as the rest of the drawing. */
export function own(shade: Shade | undefined, fallback: Color): Color {
  const { mode } = fallback
  return shade ? { value: shade[mode], token: 'own', mode, shade } : fallback
}

function attribute(name: string, { value, token, shade }: Color) {
  const style = shade ? ` style="--own:${shade.light};--own-dark:${shade.dark}"` : ''
  return `${name}="${value}" data-${name}="${token}"${style}`
}

/** Writes a fill as a fixed color, for a file with no stylesheet, and as a token, for a page with one. */
export const fill = (color: Color) => attribute('fill', color)

/** Writes a stroke the way `fill` writes a fill. */
export const stroke = (color: Color) => attribute('stroke', color)

/**
 * Writes the fill and the stroke of one element, which can have only one `style`. When both have a color of their
 * own for each mode, the stroke's are called `--own-line` and `--own-line-dark`.
 */
export function inkPair(filled: Color, lined: Color): [fill: string, stroke: string] {
  if (!filled.shade || !lined.shade) return [fill(filled), stroke(lined)]
  const pair = (name: string, { light, dark }: Shade) => `${name}:${light};${name}-dark:${dark}`
  const style = pair('--own', filled.shade) + ';' + pair('--own-line', lined.shade)
  return [fill({ ...filled, shade: undefined }), stroke({ ...lined, shade: undefined }) + ` style="${style}"`]
}

/** Writes both together. */
export const fillAndStroke = (filled: Color, lined: Color) => inkPair(filled, lined).join(' ')
