/** Reads a diagram written inside another one: the part it belongs to and where its own source is. */
import type { FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { fail } from '../syntax.mjs'
import type { Locate, Range } from './parse.js'
import type { Named } from './parts.js'

type EmbedStatement = Extract<FlowStatementNode, { type: 'Embed' }>

/** `mermaid id["Title"] { … }`. The names and ranges are those of its part, called by its ID without a title. */
export interface Embed extends Named {
  /** The other diagram's text, as offsets in this one's source. */
  body: Range
}

/**
 * Reads the head of an embedded diagram. Mermaid doesn't read its body, and neither does this.
 *
 * @throws An error with a `diagnostic` at a name or a title Relay can't use.
 */
export function readEmbed(statement: EmbedStatement, _source: string, locate: Locate): Embed {
  return fail(
    'E_UNSUPPORTED',
    locate(statement.range),
    'Relay can’t draw a diagram inside a fence yet.',
    'Put it in a fence of its own, right after this one.',
  )
}
