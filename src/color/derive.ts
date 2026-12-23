/** Derives only the tokens affected by a team's choices, keeping Relay's hand-picked colors elsewhere. */
import { dark, light, type Ink, type Palette } from '../render/ink.js'
import type { Role } from './roles.js'
import { contrast, mix, shade } from './value.js'

/** Minimum contrast for text against its background. */
export const textRatio = 4.5
/** Minimum contrast for lines against their background. */
export const lineRatio = 3

type Overrides = Partial<Record<Role, string>>
const black = '#000000'
const white = '#ffffff'

// Fitted to ink.ts. A single number is the share of the second color.
// A pair shifts lightness and scales chroma for accents that would otherwise fade toward gray.
const shares = {
  light: {
    face: 0, tint: 0.10, outside: 0.026, muted: 0.29, heading: 0.19,
    stroke: 0.53, border: 0.16, hatch: 0.63, storeGround: 0.28, workGround: 0.22, laterGround: 0.28,
    jobMuted: 0.14, jobAction: 0.20,
    laterLine: [-0.52, 1.57], attention: [-0.53, 0.81],
  },
  dark: {
    face: 0.048, tint: 0.16, outside: 0.073, muted: 0.215, heading: 0.10,
    stroke: 0.23, border: 0.27, hatch: 0.70, storeGround: 0.35, workGround: 0.20, laterGround: 0.32,
    jobMuted: 0.10, jobAction: 0.58,
    laterLine: [0.68, 1.16], attention: [0.33, 0.76],
  },
} as const
const plateShares = {
  muted: 0.14, stroke: 0.21, outside: 0.078, hatch: 0.51, row: 0.084,
  action: [0.64, 0.72], done: [0.55, 1.10], failed: [0.65, 0.79], waitingMuted: 0.17,
} as const

function strongest(background: string, a: string, b: string) {
  return contrast(a, background) >= contrast(b, background) ? a : b
}

function readable(color: string, background: string, minimum = textRatio, other = background): string {
  const passes = (ink: string) => contrast(ink, background) >= minimum && contrast(ink, other) >= minimum
  if (passes(color)) return color
  let target = strongest(background, black, white)
  if (!passes(target)) {
    target = strongest(other, black, white)
    // When no ink can be read on both, the first background wins.
    if (!passes(target)) return readable(color, background, minimum)
  }
  let low = 0
  let high = 1
  // Search the actual rounded bytes, keeping the passing end of the interval.
  while (high - low > 1 / 1024) {
    const share = (low + high) / 2
    if (passes(mix(color, target, share))) high = share
    else low = share
  }
  return mix(color, target, high)
}

/** Resolves page surfaces, group grounds and the lettering that changes with the mode. */
export function derive(mode: keyof Palette, set: Overrides): Ink {
  const p = { ...(mode === 'light' ? light : dark), ...set }
  const s = shares[mode]
  if (set.paper || set.ink) {
    p.face = mix(p.paper, p.ink, s.face)
    p.tint = mix(p.paper, p.ink, s.tint)
    p.outside = mix(p.paper, p.ink, s.outside)
    p.muted = readable(mix(p.ink, p.paper, s.muted), p.face)
    p.heading = readable(mix(p.ink, p.paper, s.heading), p.paper)
  }
  if (set.line || set.ink || set.paper)
    p.stroke = readable(mix(p.line, p.ink, s.stroke), p.face, lineRatio)
  if (set.line || set.paper) {
    p.border = readable(mix(p.line, p.paper, s.border), p.paper, lineRatio)
    p.hatch = mix(p.line, p.paper, s.hatch)
  }
  if (set.store || set.paper) p.storeGround = mix(p.paper, p.store, s.storeGround)
  if (set.gateway || set.paper) p.workGround = mix(p.paper, p.gateway, s.workGround)
  if (set.later || set.paper) {
    p.laterGround = mix(p.paper, p.later, s.laterGround)
    p.laterLine = readable(shade(p.later, s.laterLine), p.paper)
  }
  if (set.waiting || set.paper) p.attention = readable(shade(p.waiting, s.attention), p.paper)
  const muted = set.ink || set.paper ? mix(p.ink, p.paper, s.jobMuted) : p.storeMuted
  const action = set.action ? mix(p.action, mode === 'light' ? black : white, s.jobAction) : p.storeAction
  if (set.store || set.ink || set.paper || set.action) {
    p.storeInk = readable(p.ink, p.store)
    p.storeMuted = readable(muted, p.store)
    p.storeAction = readable(action, p.store)
  }
  if (set.later || set.ink || set.paper || set.action) {
    p.laterInk = readable(p.ink, p.later)
    p.laterMuted = readable(muted, p.later)
    p.laterAction = readable(action, p.later)
  }
  return p
}

/** Derives the shared gateway, status board and waiting colors from the light roles. */
export function plates(p: Ink, set: Overrides) {
  const s = plateShares
  const plate = p.ink
  const onPlate = readable(p.paper, plate)
  const surface = set.ink || set.paper
  const row = surface ? readable(mix(plate, p.paper, s.row), onPlate) : light.row
  const boardText = (color: string) => readable(color, plate, textRatio, row)
  const onWaiting = strongest(p.waiting, p.ink, p.paper)
  const waiting = surface || set.waiting
  return {
    plate, onPlate, row,
    plateMuted: surface ? boardText(mix(p.paper, plate, s.muted)) : light.plateMuted,
    plateStroke: surface || set.line
      ? readable(mix(p.line, p.paper, s.stroke), plate, lineRatio)
      : light.plateStroke,
    plateOutside: surface ? mix(plate, p.paper, s.outside) : light.plateOutside,
    plateHatch: set.ink || set.line ? mix(plate, p.line, s.hatch) : light.plateHatch,
    plateAction: surface || set.action ? boardText(shade(p.action, s.action)) : light.plateAction,
    plateDone: surface || set.done ? boardText(shade(p.done, s.done)) : light.plateDone,
    plateFailed: surface || set.failed ? boardText(shade(p.failed, s.failed)) : light.plateFailed,
    plateWaiting: surface || set.waiting ? boardText(p.waiting) : light.plateWaiting,
    waiting: p.waiting,
    onWaiting: readable(onWaiting, p.waiting),
    waitingMuted: waiting
      ? readable(mix(onWaiting, p.waiting, s.waitingMuted), p.waiting)
      : light.waitingMuted,
    waitingStroke: waiting || set.line ? readable(p.stroke, p.waiting, lineRatio) : light.waitingStroke,
    waitingHatch: set.line || set.paper ? p.hatch : light.waitingHatch,
  }
}
