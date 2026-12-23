/** Concrete colors keep an exported file readable with styles and scripts disabled. */
import { fill, type Color } from './plates.js'

export const light = {
  paper: '#ffffff',
  face: '#ffffff',
  tint: '#e4ece8',
  ink: '#121816',
  muted: '#52605b',
  line: '#63726c',
  stroke: '#36443e',
  border: '#7b8983',
  heading: '#3b4843',
  outside: '#f8faf9',
  hatch: '#c6ccc5',
  action: '#2254b5',
  attention: '#915400',
  done: '#12694f',
  failed: '#b13833',
  // Flat color says what a part does. The paler set grounds the groups.
  store: '#8fdfe6',
  gateway: '#8b9dff',
  later: '#ffb0d5',
  storeGround: '#e0f5f7',
  workGround: '#e6e9ff',
  laterGround: '#ffe9f3',
  laterLine: '#a62a70',
  // Text printed on a job color. Each color has its own, because a team can make one dark and the other pale.
  storeInk: '#121816',
  storeMuted: '#2f3b37',
  storeAction: '#1b4391',
  laterInk: '#121816',
  laterMuted: '#2f3b37',
  laterAction: '#1b4391',
  // A gateway, a status board and a waiting part look the same on a light and a dark page.
  plate: '#121816',
  onPlate: '#ffffff',
  plateMuted: '#d8e1df',
  plateStroke: '#80948b',
  plateOutside: '#202e29',
  plateHatch: '#3a4742',
  plateAction: '#95baff',
  plateDone: '#77d7b3',
  plateFailed: '#ff9d9b',
  plateWaiting: '#f4b740',
  row: '#1e2a33',
  waiting: '#f4b740',
  onWaiting: '#121816',
  waitingMuted: '#402d0b',
  waitingStroke: '#36443e',
  waitingHatch: '#c6ccc5',
}
export type Ink = typeof light
/** The name of a color, such as `store` or `laterLine`. */
export type Token = keyof Ink
/** Every color a drawing can use in each mode, as `#rrggbb` in lower case. */
export interface Palette {
  light: Ink
  dark: Ink
}
export const dark: Ink = {
  paper: '#141b19',
  face: '#1b2824',
  tint: '#30433c',
  ink: '#edf3f0',
  muted: '#bac9c2',
  line: '#96a8a1',
  stroke: '#a9bbb2',
  border: '#71857c',
  heading: '#d4e0da',
  outside: '#202e29',
  hatch: '#3a4742',
  action: '#95baff',
  attention: '#ffd477',
  done: '#77d7b3',
  failed: '#ff9d9b',
  store: '#1d6b74',
  gateway: '#7482f0',
  later: '#8c3768',
  storeGround: '#17363a',
  workGround: '#22294a',
  laterGround: '#3a2233',
  laterLine: '#ff9ccb',
  storeInk: '#edf3f0',
  storeMuted: '#d5e0db',
  storeAction: '#d3e2ff',
  laterInk: '#edf3f0',
  laterMuted: '#d5e0db',
  laterAction: '#d3e2ff',
  plate: '#121816',
  onPlate: '#ffffff',
  plateMuted: '#d8e1df',
  plateStroke: '#80948b',
  plateOutside: '#202e29',
  plateHatch: '#3a4742',
  plateAction: '#95baff',
  plateDone: '#77d7b3',
  plateFailed: '#ff9d9b',
  plateWaiting: '#f4b740',
  row: '#1e2a33',
  waiting: '#f4b740',
  onWaiting: '#121816',
  waitingMuted: '#402d0b',
  waitingStroke: '#36443e',
  waitingHatch: '#c6ccc5',
}

/** Escape a text node or double-quoted attribute, including XML control characters. */
export function escape(value: string) {
  return value
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '�')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/** Keep line breaks, spacing and font weights independent of a host's typography. */
export function text(
  value: string,
  x: number,
  y: number,
  color: Color,
  weight = 400,
  size = 13,
  options = '',
) {
  return `<text x="${x}" y="${y}" ${fill(color)} font-size="${size}" font-weight="${weight}" ${options}>${escape(value.normalize('NFC'))}</text>`
}
