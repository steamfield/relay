/** Names links, and decides which one two parts mean when more than one joins them. */

/**
 * Encodes a part's ID, or a link's ID as its author wrote it. This is Mermaid's own rule. It keeps a part
 * called `B#2` from being taken for a second link to `B`, and a written ID never holds a bare `>`.
 */
export const encoded = (id: string) => id.replace(/[%>@#]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())

/**
 * Returns the ID of a link that has none of its own: `from>to`, then `from>to#2`.
 *
 * @param ordinal - Which link from one part to the other this is, counting from 1 and including the
 *   ones that have an ID of their own.
 */
export function linkId(from: string, to: string, ordinal = 1) {
  return encoded(from) + '>' + encoded(to) + (ordinal > 1 ? '#' + ordinal : '')
}

/** Tells whether an author named this link. Only an ID made from the link's parts holds a bare `>`. */
export const isWritten = (id: string) => !id.includes('>')

/** Finds the first link from one part to another, or the first one the other way when there is none. */
export function linkBetween<E extends { from: string; to: string }>(
  edges: readonly E[],
  from: string,
  to: string,
): E | undefined {
  return (
    edges.find((edge) => edge.from === from && edge.to === to) ??
    edges.find((edge) => edge.from === to && edge.to === from)
  )
}
