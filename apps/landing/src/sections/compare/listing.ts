/** Splits the example's first diagram into the lines Mermaid reads and the lines only Relay reads. */

const FIRST_DIAGRAM = /^(```mermaid\n[\s\S]*?\n)```$/m;
const RELAY_LINE = /^(\s*%%@\S+)(.*)$/;

/** One of Relay's lines, with the word that says what it does apart from the rest. */
export type RelayLine = { directive: string; rest: string };

/** Both groups keep the file's order. The closing fence is left to whoever shows them. */
export type Listing = { mermaid: string[]; relay: RelayLine[] };

/**
 * Reads the first diagram in `markdown`.
 * @throws {Error} When there is none, or when a Mermaid line follows Relay's.
 */
export function listFirstDiagram(markdown: string): Listing {
  const source = FIRST_DIAGRAM.exec(markdown)?.[1];
  if (!source) throw new Error("The example has no Mermaid block to list.");
  const listing: Listing = { mermaid: [], relay: [] };
  for (const line of source.split("\n").filter((text) => text.trim() !== "")) {
    const [, directive, rest = ""] = RELAY_LINE.exec(line) ?? [];
    if (directive) listing.relay.push({ directive, rest });
    else if (listing.relay.length === 0) listing.mermaid.push(line);
    else
      throw new Error(`"${line.trim()}" comes after Relay's lines, so the listing can't be split.`);
  }
  return listing;
}
