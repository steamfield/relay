/** Copies one commit into a clean temporary project, so ignored files can never reach an artifact. */

/**
 * Exports and installs the project's files. Call `close` to remove the copy.
 *
 * @throws When the project is not a git checkout, has changes without `allowDirty`, or fails to install.
 */
export async function exportSource() {
  throw new Error('not implemented')
}
