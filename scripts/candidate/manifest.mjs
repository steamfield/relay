/** Describes a candidate directory by content and checks a directory against its description. */

/**
 * Hashes the artifacts in `directory` and the `inputs` under `project` into a manifest.
 * Directories in `inputs` are walked. The caller writes the returned value with `serialize`.
 */
export async function buildManifest() {
  throw new Error('not implemented')
}

/** The exact text of `manifest.json`: two-space JSON with a final newline. */
export function serialize() {
  throw new Error('not implemented')
}

/**
 * Reads `manifest.json` in a candidate directory and checks every file against it.
 *
 * @throws When the manifest is unreadable or a file is missing, extra or changed.
 */
export async function verifyManifest() {
  throw new Error('not implemented')
}
