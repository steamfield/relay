/** Concrete colors keep an exported file readable with styles and scripts disabled. */
export const light = {
  paper: '#ffffff',
  face: '#ffffff',
  tint: '#e4ece8',
  ink: '#121816',
  muted: '#52605b',
  line: '#63726c',
  stroke: '#36443e',
  group: '#f6f8f8',
  border: '#cdd5d2',
  outside: '#f8faf9',
  hatch: '#c6ccc5',
  action: '#2254b5',
  attention: '#915400',
  done: '#12694f',
  failed: '#b13833',
}
export type Ink = typeof light
export const dark: Ink = {
  paper: '#141b19',
  face: '#1b2824',
  tint: '#30433c',
  ink: '#edf3f0',
  muted: '#bac9c2',
  line: '#96a8a1',
  stroke: '#a9bbb2',
  group: '#202e29',
  border: '#697c74',
  outside: '#202e29',
  hatch: '#3a4742',
  action: '#95baff',
  attention: '#ffd477',
  done: '#77d7b3',
  failed: '#ff9d9b',
}
export const inverse = { ...dark, face: '#121816', stroke: '#80948b', ink: '#ffffff', muted: '#d8e1df' }
export const waiting = { ...light, face: '#f4b740', muted: '#402d0b', action: '#121816' }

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
  fill: string,
  weight = 400,
  size = 13,
  options = '',
) {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" ${options}>${escape(value.normalize('NFC'))}</text>`
}
