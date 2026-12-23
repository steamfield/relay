/** Finds the places in one run of diagrams that name a part of another, which only `%%@changes` can do. */
import type { Document, Root } from '../markdown/index.js'
import type { Mention } from './mentions.js'

/** Returns every mention of a part of `run` in the `%%@changes` of the whole document, in source order. */
export function changesMentions(document: Document, run: Root): Mention[] {
  throw new Error('not implemented')
}
