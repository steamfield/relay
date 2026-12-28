/** The themes Relay comes with: how each one draws, and its colors. Only data. */
import type { Colors } from '../color/roles.js'
import { switchboard, type Look } from './look.js'

/** `colors` go through the same checks as a team's own. A role a theme leaves out is Relay's. */
interface Theme {
  look: Look
  colors: Pick<Colors, 'light' | 'dark'>
}

/** Relay's own look, and the others. */
export const themes = {
  switchboard: { look: switchboard, colors: {} },
  press: {
    look: { print: 'halftone', corners: 'square', line: 'heavy', links: 'heavy', paper: 'plain', font: 'bitter' },
    colors: {
      light: {
        paper: '#ffffff', ink: '#0d0d0d', line: '#3d3d3d', action: '#1b46b8',
        store: '#58c3d8', later: '#f58ab4', gateway: '#9a9af5',
      },
      dark: {
        paper: '#111111', ink: '#f7f7f5', line: '#b9b9b5', action: '#a3bfff',
        store: '#1c7688', later: '#9c3a66', gateway: '#8b8bf0',
      },
    },
  },
} satisfies Record<string, Theme>

/** The name of a theme. */
export type ThemeName = keyof typeof themes
