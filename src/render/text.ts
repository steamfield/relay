/** Writes text into a drawing, escaped. */
import { fill, type Color } from './plates.js'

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
