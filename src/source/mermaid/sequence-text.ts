/** Finds the text a sequence statement was written with, which Mermaid's tree has no place for. */
import type { Range } from './parse.js'

/**
 * Finds the text of a message or a note between its colon and the end of its statement.
 *
 * @param statement - Where Mermaid says the statement is.
 * @returns The place of the text without the blanks around it, which is empty for a statement without any.
 */
export function textRange(source: string, statement: Range): Range {
  throw new Error('not implemented: ' + source.length + statement.start)
}
