/** Decide whether a read can replace the editor without discarding an edit. */

/** A matching edit is saved even if another editor wrote it. */
export function diskChange(saved, edited, disk, awaitingChoice = false) {
  if (edited === disk) return 'saved'
  if (edited === saved && !awaitingChoice) return 'replace'
  if (disk === saved) return 'unchanged'
  return 'conflict'
}
