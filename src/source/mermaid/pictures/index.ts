/** The types Mermaid draws, each with its reader. A type that isn't admitted yet stays with the host. */
import { codeOf } from '../parse.js'
import { gitGraph } from './git-graph.js'
import type { PictureGraph, PictureReader } from './graph.js'
import { mindmap } from './mindmap.js'
import { pie } from './pie.js'
import { timeline } from './timeline.js'
import { xychart } from './xychart.js'

/** The types Relay draws, in the order a message lists them. */
export const pictureReaders = [pie, xychart, mindmap, timeline, gitGraph].filter(({ admitted }) => admitted)

/** Finds the reader of a diagram, given its text from the header on. */
export const pictureReader = (code: string): PictureReader | undefined =>
  pictureReaders.find(({ header }) => header.test(code))

/**
 * Reads a source that `diagramType` called a picture.
 *
 * @throws An error with a `diagnostic` at the exact token.
 */
export function readPicture(source: string): PictureGraph {
  const lines = source.split('\n').map((line) => line.trim())
  // A header that broken front matter hides, as `diagramType` finds it.
  const code = codeOf(source).trim() || lines.find(pictureReader)!
  return pictureReader(code)!.read(source)
}
