/** Splits the example's first diagram into the lines Mermaid reads and the lines only Relay reads. */
import { type Command, firstDiagram, splitCommand } from "../../diagrams/source";

/** Both groups keep the file's order. */
export type Listing = { mermaid: string[]; relay: Command[] };

/**
 * Reads the first diagram in `markdown`.
 * @throws {Error} When there is none, or when a Mermaid line follows Relay's.
 */
export function listFirstDiagram(markdown: string): Listing {
  const listing: Listing = { mermaid: [], relay: [] };
  for (const line of firstDiagram(markdown).filter((text) => text.trim() !== "")) {
    const command = splitCommand(line);
    if (command) listing.relay.push(command);
    else if (listing.relay.length === 0) listing.mermaid.push(line);
    else
      throw new Error(`"${line.trim()}" comes after Relay's lines, so the listing can't be split.`);
  }
  return listing;
}
