/** Reads the text of a Relay file: its first diagram, and which lines are Relay's. */

/**
 * Returns the lines inside the first Mermaid block, without its fences.
 * @throws {Error} When there is none.
 */
export function firstDiagram(markdown: string): string[] {
  const block = /^```mermaid\n([\s\S]*?)\n```$/m.exec(markdown)?.[1];
  if (!block) throw new Error("The example has no Mermaid block.");
  return block.split("\n");
}

/** One of Relay's lines: the command, with the space before it, and what follows. */
export type Command = { command: string; rest: string };

/** Splits a line that starts with one of Relay's commands. Any other line gives nothing. */
export function splitCommand(line: string): Command | undefined {
  const [, command, rest = ""] = /^(\s*%%@\w+)(.*)$/.exec(line) ?? [];
  return command === undefined ? undefined : { command, rest };
}
