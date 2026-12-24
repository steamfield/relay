/** Reads an XY chart: its axes, its bars and lines, and where a chart with bars starts. */
import type { PictureReader } from './graph.js'

/** XY charts. */
export const xychart: PictureReader = {
  header: /^xychart(?:-beta)?(?=[\s;]|$)/, name: 'xychart', called: 'an XY chart', admitted: false,
  read() {
    throw new Error('not implemented')
  },
}
