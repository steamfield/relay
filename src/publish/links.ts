/** Says which figures lead to which, once all of them are written. */
import type { ViewTies } from '../contract.js'
import type { Document, Root } from '../markdown/index.js'

/** What the figures of one root take from other roots, by the path of the view. */
export type Ties = ReadonlyMap<string, ViewTies>

/**
 * Finds the ties of every root that has any.
 * @param written - The figure ID of every view that has HTML, by the root it's in and then by its path.
 */
export function tiesBetween(
  doc: Document, written: ReadonlyMap<Root, ReadonlyMap<string, string>>,
): ReadonlyMap<Root, Ties> {
  throw new Error('not implemented')
}

/** Writes down what a reader can see or follow in the ties of a root, without the figure IDs. */
export function tiesText(root: Root, ties: Ties): string {
  throw new Error('not implemented')
}
