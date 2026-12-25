/** Measures the plates of a timeline, which are the same whichever way time runs. */
import type { PictureData } from '../../contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'

/** The sections in reading order, including any periods before the first heading. */
export type Sections = Extract<PictureData, { kind: 'timeline' }>['sections']

/** Measures a period with room on either side of a four-digit year. */
export const periodWidth = (name: string) => Math.max(58, Math.ceil(wordsWidth(name, 15, 600)) + 16)

/** Places a period at its natural height before aligning it with its row. */
export function periodAt(name: string, x: number, y: number, width: number) {
  const lines = wrapped(name, width - 16, 15, 600)
  return { area: { x, y, width, height: 32 + (lines.length - 1) * 19.5 }, lines }
}

/** Stacks events below one another, leaving room for their offset fills. */
export function eventsAt(events: string[], x: number, y: number, width: number) {
  return events.map(event => {
    const lines = wrapped(event, width - 12, 14)
    const height = 32 + (lines.length - 1) * 18.2
    const area = { x, y, width, height }
    y += height + 10
    return { area, lines }
  })
}
