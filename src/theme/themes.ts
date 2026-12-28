/** The themes Relay comes with: how each one draws, and its colors. Only data. */
import type { Colors } from '../color/roles.js'
import { switchboard, type Look } from './look.js'

/** `colors` go through the same checks as a team's own. A role a theme leaves out is Relay's. */
interface Preset {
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
  blueprint: {
    look: { print: 'inline', corners: 'square', line: 'fine', links: 'fine', paper: 'grid', font: 'system' },
    colors: {
      light: {
        paper: '#ffffff', ink: '#0e2a65', line: '#3f669f', action: '#b4380c',
        store: '#7ccbe0', later: '#eaa0d0', gateway: '#8ea2f2',
      },
      dark: {
        paper: '#0b2550', ink: '#eef5ff', line: '#a5c1ea', action: '#ffb48a',
        store: '#1f7f9c', later: '#9a4a86', gateway: '#8ea2f2', done: '#8fe3bf', failed: '#ffb0ad',
      },
    },
  },
  transit: {
    look: { print: 'outline', corners: 'soft', line: 'heavy', links: 'track', paper: 'plain', font: 'system' },
    colors: {
      light: {
        paper: '#ffffff', ink: '#16203a', line: '#636e88', action: '#0a5fc2',
        store: '#10a899', later: '#e0478f', gateway: '#7c6cf0',
      },
      dark: {
        paper: '#121826', ink: '#f1f4fa', line: '#8995ae', action: '#7db8ff',
        store: '#158478', later: '#a83a70', gateway: '#8d7ef5',
      },
    },
  },
  blocks: {
    look: { print: 'side', corners: 'small', line: 'regular', links: 'heavy', paper: 'plain', font: 'rubik' },
    colors: {
      light: {
        paper: '#ffffff', ink: '#1c2333', line: '#5f6b80', action: '#2a52cc',
        store: '#6fdcc6', later: '#ffa3b8', gateway: '#8f93ff',
      },
      dark: {
        paper: '#161a24', ink: '#f2f4f9', line: '#a0abc0', action: '#a5b9ff',
        store: '#1c7565', later: '#933f58', gateway: '#8286f2',
      },
    },
  },
} satisfies Record<string, Preset>

/** The name of a theme. */
export type ThemeName = keyof typeof themes
