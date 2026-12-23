/**
 * Joins, splits and spells the path of a view. A stored path is the IDs along it, encoded and joined with
 * dots, so an ID with a dot of its own can't be taken for two. An author writes the same path with quotes.
 */

/** An ID that a command can hold without quotes. */
const bare = /^\w[\w-]*$/

/** Encodes one ID for a stored path. Every character except ASCII letters, digits, `_` and `-` is escaped. */
export const segment = (id: string) =>
  encodeURIComponent(id).replace(/[.!~*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())

/** Returns the stored path of the view inside a part. */
export const join = (path: string, id: string) => path + '.' + segment(id)

/**
 * Returns the IDs along a stored path, the root first.
 *
 * @throws {URIError} When an escape in the path is broken. A checked path never has one.
 */
export const idsIn = (path: string) => path.split('.').map(decodeURIComponent)

/** Returns the stored path one level up, or an empty string for a root. */
export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('.')))

/** Returns the last ID in a stored path. */
export const lastId = (path: string) => decodeURIComponent(path.slice(path.lastIndexOf('.') + 1))

/** Spells an ID the way a command names it: as it is, or in double quotes when it has other characters. */
export const spelledId = (id: string) => (bare.test(id) ? id : '"' + id.replace(/["\\]/g, '\\$&') + '"')

/** Spells a stored path the way an author writes it: `shop."api.v2"`. */
export const spelledPath = (path: string) => idsIn(path).map(spelledId).join('.')

/** One ID in a path as it was written. The offsets count from the start of the path and cover any quotes. */
export interface WrittenId {
  id: string
  start: number
  end: number
}

/**
 * Reads a path, or a single ID, as an author wrote it.
 *
 * @returns Undefined when a name is empty or has a control character, a quote is open, or a character
 * outside quotes needs them.
 */
export function readPath(written: string): WrittenId[] | undefined {
  const names: WrittenId[] = []
  const name = /"((?:[^"\\\p{Cc}]|\\["\\])+)"|\w[\w-]*/uy
  for (let start = 0; ; start = name.lastIndex + 1) {
    name.lastIndex = start
    const found = name.exec(written)
    if (!found) return undefined
    const [token, quoted] = found
    names.push({
      id: quoted === undefined ? token : quoted.replace(/\\(["\\])/g, '$1'),
      start,
      end: name.lastIndex,
    })
    if (name.lastIndex === written.length) return names
    if (written[name.lastIndex] !== '.') return undefined
  }
}
