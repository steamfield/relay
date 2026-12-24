/** Reads a timeline: its sections, periods and events. */
import type { PictureReader } from './graph.js'

/** Timelines. */
export const timeline: PictureReader = {
  header: /^timeline(?=[\s;]|$)/, name: 'timeline', called: 'a timeline', admitted: false,
  read() {
    throw new Error('not implemented')
  },
}
