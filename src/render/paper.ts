/** Draws what a theme prints on the paper itself, under everything else. */
import type { Rect } from '../contract.js'
import type { Ground } from './print.js'

/** Returns the faint lines of squared paper over a whole drawing. It draws none yet. */
export function grid(_paper: Pick<Rect, 'x' | 'w' | 'h'>, _on: Ground): string {
  return ''
}
