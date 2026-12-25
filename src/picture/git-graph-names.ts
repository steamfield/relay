/** Names the commits in a Git history and the tags of copies. */
import type { PictureCommit } from '../contract.js'

/**
 * What a sentence calls a commit: its label, or "Commit 3".
 *
 * @param place - Its place among the commits, from 0.
 */
export const nameOf = ({ id, message }: PictureCommit, place: number) => id || message || 'Commit ' + (place + 1)
