/** Names the CSS variables that carry a palette. The stylesheets read them and fall back to Relay's colors. */
import type { Ink, Palette, Token } from '../render/ink.js'

const kebab = (token: string) => token.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())

/** Returns the variable a stylesheet reads for a token: `laterLine` is `--relay-later-line`. */
export const variable = (token: Token) => '--relay-' + kebab(token)

/** Returns the variable a palette sets for one mode: `--relay-dark-later-line`. */
export const modeVariable = (mode: keyof Palette, token: Token) => '--relay-' + mode + '-' + kebab(token)

/** Returns the `style` attribute's value that gives a figure or a section its palette. */
export function paletteStyle(palette: Palette): string {
  const declare = (mode: keyof Palette) =>
    (Object.keys(palette[mode]) as (keyof Ink)[]).map((token) => modeVariable(mode, token) + ':' + palette[mode][token])
  return [...declare('light'), ...declare('dark')].join(';')
}
