/** What the commits of a Git graph are called, the same on their labels, on the tags of copies and in the list. */
import type { PictureCommit } from '../../contract.js'

type Named = Pick<PictureCommit, 'id' | 'message'>

/** The words on a commit's label. A commit without an ID or a message has none. */
export const labelOf = ({ id, message }: Named) => id ?? message ?? ''

/**
 * What a sentence calls a commit: its label, or "Commit 3".
 *
 * @param place - Its place among the commits, from 0.
 */
export const nameOf = (commit: Named, place: number) => labelOf(commit) || 'Commit ' + (place + 1)

/** The words on a commit's tags. A copy its author gave none has one that says what it copies. */
export const tagsOf = ({ tags, copies }: PictureCommit) => (copies && !tags.length ? ['Copy of ' + copies] : tags)
