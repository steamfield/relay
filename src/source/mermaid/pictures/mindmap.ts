/** Reads a mindmap: its topics and how deep each one is. */
import type { PictureReader } from './graph.js'

/** Mindmaps. */
export const mindmap: PictureReader = {
  header: /^mindmap(?=[\s;]|$)/, name: 'mindmap', called: 'a mindmap', admitted: false,
  read() {
    throw new Error('not implemented')
  },
}
