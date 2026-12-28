/**
 * Five themes beside today's look. `colors` goes through Relay's real option, so its contrast checks run on them.
 * The layout is Relay's own and is the same in all of them. `adjust` scales a font, in percent, so it fits in the
 * room Relay keeps for system fonts.
 */
export const themes = [
  {
    id: 'switchboard', name: 'Switchboard', font: null, colors: undefined,
    about: 'What Relay draws today. Flat color printed out of register.',
  },
  {
    id: 'blueprint', name: 'Blueprint', font: null,
    about: 'A drafting sheet. Thin lines run past the corners, and a second line in the job’s color follows the outline.',
    colors: {
      light: { paper: '#ffffff', ink: '#12336b', line: '#3f669f', action: '#b4380c', store: '#7ccbe0', later: '#eaa0d0', gateway: '#8ea2f2' },
      dark: { paper: '#10305f', ink: '#eef5ff', line: '#a5c1ea', action: '#ffb48a', store: '#1f7f9c', later: '#9a4a86', gateway: '#8ea2f2', done: '#8fe3bf', failed: '#ffb0ad' },
    },
  },
  {
    id: 'sketch', name: 'Sketch', font: 'Shantell Sans', file: 'shantell-sans', adjust: 96,
    about: 'Drawn by hand, for a plan that isn’t settled. Color is a marker stroke that misses the lines.',
    colors: {
      light: { paper: '#ffffff', ink: '#25252b', line: '#5d5d68', action: '#1d5bc4', store: '#9be3c6', later: '#ffb7a6', gateway: '#c6b6ff' },
      dark: { paper: '#1d2024', ink: '#f3f3f0', line: '#a9abb3', action: '#9cc0ff', store: '#226b54', later: '#8b4637', gateway: '#8f7ce0' },
    },
  },
  {
    id: 'press', name: 'Press', font: 'Bitter', file: 'bitter',
    about: 'A newspaper graphic. Heavy black lines, square corners and halftone dots.',
    colors: {
      light: { paper: '#ffffff', ink: '#0d0d0d', line: '#3d3d3d', action: '#1b46b8', store: '#58c3d8', later: '#f58ab4', gateway: '#9a9af5' },
      dark: { paper: '#111111', ink: '#f7f7f5', line: '#b9b9b5', action: '#a3bfff', store: '#1c7688', later: '#9c3a66', gateway: '#8b8bf0' },
    },
  },
  {
    id: 'transit', name: 'Transit', font: null,
    about: 'A metro map. Links are thick lines with wide bends, and the outline of a part carries the color.',
    colors: {
      light: { paper: '#ffffff', ink: '#16203a', line: '#76829c', action: '#0a5fc2', store: '#10a899', later: '#e0478f', gateway: '#7c6cf0' },
      dark: { paper: '#121826', ink: '#f1f4fa', line: '#8995ae', action: '#7db8ff', store: '#158478', later: '#a83a70', gateway: '#8d7ef5' },
    },
  },
  {
    id: 'blocks', name: 'Blocks', font: 'Rubik', file: 'rubik',
    about: 'Parts are solid pieces with a side you can see. The side carries the color and the top stays free for state.',
    colors: {
      light: { paper: '#ffffff', ink: '#1c2333', line: '#5f6b80', action: '#2a52cc', store: '#6fdcc6', later: '#ffa3b8', gateway: '#8f93ff' },
      dark: { paper: '#161a24', ink: '#f2f4f9', line: '#a0abc0', action: '#a5b9ff', store: '#1c7565', later: '#933f58', gateway: '#8286f2' },
    },
  },
]
