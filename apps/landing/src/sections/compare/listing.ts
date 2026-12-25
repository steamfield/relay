/**
 * Tells the lines Mermaid reads from the lines only Relay reads, in an example's first diagram, and
 * how many of them a folded listing shows.
 */
import { type Command, firstDiagram, splitCommand } from "../../diagrams/source";

/** Lines next to each other that have the same reader. */
export type Run = { reader: "mermaid"; lines: string[] } | { reader: "relay"; lines: Command[] };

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

/**
 * Reads the first diagram in `markdown` in the file's order, for a sequence, where Relay's lines stand
 * between the messages they are about.
 * @throws {Error} When there is none.
 */
export function listInOrder(markdown: string): Run[] {
  const runs: Run[] = [];
  for (const line of firstDiagram(markdown).filter((text) => text.trim() !== "")) {
    const command = splitCommand(line);
    const last = runs.at(-1);
    if (command) {
      if (last?.reader === "relay") last.lines.push(command);
      else runs.push({ reader: "relay", lines: [command] });
    } else if (last?.reader === "mermaid") last.lines.push(line);
    else runs.push({ reader: "mermaid", lines: [line] });
  }
  return runs;
}

/**
 * How many of Relay's lines there are up to the end of a step, which is where a folded listing stops.
 *
 * @throws {Error} When no step follows it, so there is nothing to fold.
 */
export function countThrough(steps: number, commands: readonly Command[]): number {
  const starts = commands.flatMap(({ command }, index) =>
    command.trim() === "%%@step" ? [index] : [],
  );
  const next = starts[steps];
  if (next === undefined)
    throw new Error(`The listing has ${starts.length} steps, so none can be folded.`);
  return next;
}
