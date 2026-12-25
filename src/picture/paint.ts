/** Works out the color of each role in a picture, for both modes of a palette at once. */
import type { OwnColor, Picture, Shade } from '../contract.js'
import { lineRatio, textRatio } from '../color/derive.js'
import { contrast, mix, readColor, shade } from '../color/value.js'
import { dark, type Ink, type Palette, type Token } from '../render/ink.js'

export interface PicturePaint {
  /**
   * By the name of the role, as in `fill1`, `on-fill1` and `own0`. A role that is one of the palette's colors is
   * its token, so it follows the page. Any other is worked out here, light and dark.
   */
  colors: ReadonlyMap<string, Token | Shade>
  /**
   * The author's colors that had to change, each by the name of its role. `own` is its place in `Picture.own`.
   * The words on a line need more contrast than the line, so they can change alone.
   */
  swaps: { role: string; own: number; mode: 'light' | 'dark' }[]
}

type Mode = keyof Palette
type Colors = Map<string, Token | Shade>

const modes = ['light', 'dark'] as const
const black = '#000000'
const white = '#ffffff'
/** No palette has these two. DESIGN.md owns their values. */
const green: Shade = { light: '#c9e08f', dark: '#4c6420' }
const red: Shade = { light: '#f4a6a0', dark: '#8c3a35' }
/** What a chart uses in place of two of Relay's own dark colors, as the approved drawings have them. */
const darkFills = { gateway: '#4d59b8', tint: '#53655e' }
/** The roles that are colors of the palette. */
const tokens = ['paper', 'ink', 'heading', 'muted', 'line', 'border', 'stroke', 'face', 'tint',
  'plate', 'onPlate', 'plateStroke'] as const
const lineCount = 8
/** How finely a color moves while it looks for one that can be read. */
const steps = 64

/** Moves a color away from another in small steps, keeping its hue, until the two have enough contrast. */
function movedFrom(against: string, color: string, ratio: number): string {
  const direction = contrast(white, against) > contrast(black, against) ? 1 : -1
  let moved = color
  for (let step = 1; step <= steps && contrast(moved, against) < ratio; step++)
    moved = shade(color, [(direction * step) / steps, 1])
  return moved
}

/** Twelve grounds that ink can be read on. The last six are the first six, mixed half with paper. */
function fillsIn(mode: Mode, colors: Ink): string[] {
  const chosen = (token: keyof typeof darkFills) =>
    mode === 'dark' && colors[token] === dark[token] ? darkFills[token] : colors[token]
  const readable = (color: string) => movedFrom(colors.ink, color, textRatio)
  const strong = [chosen('gateway'), colors.store, colors.later, green[mode], chosen('tint'), red[mode]].map(readable)
  return [...strong, ...strong.map((color) => readable(mix(color, colors.paper, 0.5)))]
}

/** Six colors for lines, which can also be used for words on paper. */
function linesIn(mode: Mode, colors: Ink): string[] {
  const readable = (color: string) => movedFrom(colors.paper, color, textRatio)
  return [colors.stroke, colors.action, colors.laterLine, ...[colors.store, green[mode], red[mode]].map(readable)]
}

const inBoth = (colorIn: (mode: Mode) => string): Shade => ({ light: colorIn('light'), dark: colorIn('dark') })

/** Paper or ink, whichever reads better. It's a token when that is the same one in both modes. */
function onLine(line: Shade, palette: Palette): Token | Shade {
  const better = (mode: Mode) => {
    const { paper, ink } = palette[mode]
    return contrast(paper, line[mode]) >= contrast(ink, line[mode]) ? 'paper' : 'ink'
  }
  return better('light') === better('dark') ? better('light') : inBoth((mode) => palette[mode][better(mode)])
}

/** The grounds behind sections in the first three fills, which are those of the groups in a map. */
const grounds: readonly Token[] = ['workGround', 'storeGround', 'laterGround']
/** A ground for any other fill: one part of it in four, and the rest paper. A section's name can be read on it. */
const groundOf = (color: Shade, palette: Palette) =>
  inBoth((mode) => {
    const { paper, heading } = palette[mode]
    return movedFrom(heading, mix(paper, color[mode], 0.25), textRatio)
  })

/** Every role that doesn't depend on the author. */
function relayRoles(palette: Palette): Colors {
  const fills = { light: fillsIn('light', palette.light), dark: fillsIn('dark', palette.dark) }
  const lines = { light: linesIn('light', palette.light), dark: linesIn('dark', palette.dark) }
  const colors: Colors = new Map(tokens.map((token) => [token, token]))
  for (const ground of ['paper', 'face', 'tint']) colors.set('on-' + ground, 'ink')
  for (const i of fills.light.keys()) {
    colors.set('fill' + (i + 1), inBoth((mode) => fills[mode][i]))
    colors.set('on-fill' + (i + 1), 'ink')
    colors.set('ground' + (i + 1), grounds[i] ?? groundOf(inBoth((mode) => fills[mode][i]), palette))
  }
  for (let i = 0; i < lineCount; i++) {
    const line = inBoth((mode) => lines[mode][i % lines[mode].length])
    colors.set('line' + (i + 1), line)
    colors.set('on-line' + (i + 1), onLine(line, palette))
  }
  return colors
}

/** Returns an author's color as it's drawn in one mode. `colorOf` gives the color of a role in that mode. */
function drawnAs({ use, on = 'paper' }: OwnColor, written: string, { paper, ink }: Ink, colorOf: (role: string) => string) {
  if (use === 'area') return written
  if (use === 'ground') return movedFrom(ink, written, textRatio)
  if (use === 'line') return movedFrom(paper, written, lineRatio)
  return contrast(written, colorOf(on)) >= textRatio ? written : colorOf('on-' + on)
}

/** The drawing, an XY chart's legend and the warnings all use this, so they never disagree. */
export function picturePaint({ own }: Picture, palette: Palette): PicturePaint {
  const colors = relayRoles(palette)
  const swaps: PicturePaint['swaps'] = []
  const colorIn = (mode: Mode) => (role: string) => {
    const color = colors.get(role)!
    return typeof color === 'string' ? palette[mode][color] : color[mode]
  }
  // Text comes last, because it can lie on another of the author's colors.
  const inOrder = [...own.entries()].sort(([, a], [, b]) => Number(a.use === 'text') - Number(b.use === 'text'))
  for (const [i, color] of inOrder) {
    const written = inBoth((mode) => readColor(color.color, palette[mode].paper)!)
    const drawn = inBoth((mode) => drawnAs(color, written[mode], palette[mode], colorIn(mode)))
    for (const mode of modes) if (drawn[mode] !== written[mode]) swaps.push({ role: 'own' + i, own: i, mode })
    colors.set('own' + i, drawn)
    colors.set('ground-own' + i, groundOf(drawn, palette))
    colors.set('on-own' + i, inBoth((mode) => {
      const { ink, paper } = palette[mode]
      return [ink, paper, black, white].find((text) => contrast(text, drawn[mode]) >= textRatio)!
    }))
    if (color.use !== 'line') continue
    const words = inBoth((mode) => movedFrom(palette[mode].paper, written[mode], textRatio))
    for (const mode of modes) if (words[mode] !== written[mode]) swaps.push({ role: 'text-own' + i, own: i, mode })
    colors.set('text-own' + i, words)
  }
  return { colors, swaps }
}
