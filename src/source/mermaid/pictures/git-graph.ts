/** Reads a Git graph: its commits, their labels and its branches. */
import type { PictureReader } from './graph.js'

/** Git graphs. */
export const gitGraph: PictureReader = {
  header: /^gitGraph(?=[\s:]|$)/, name: 'gitGraph', called: 'a Git graph', admitted: false,
  read() {
    throw new Error('not implemented')
  },
}
