/** Reads the text of a Relay file: its blocks, its first diagram, and which lines are Relay's. */

/**
 * Returns the lines inside the first Mermaid block, without its fences.
 * @throws {Error} When there is none.
 */
export function firstDiagram(markdown: string): string[] {
  const block = /^```mermaid\n([\s\S]*?)\n```$/m.exec(markdown)?.[1];
  if (!block) throw new Error("The example has no Mermaid block.");
  return block.split("\n");
}

/**
 * Returns a file's Mermaid blocks with their fences, without the text around them. Blocks that follow each
 * other in the file stay connected.
 * @throws {Error} When there is none.
 */
export function diagramsIn(markdown: string): string {
  const blocks = markdown.match(/^```mermaid\n[\s\S]*?\n```$/gm);
  if (!blocks) throw new Error("The example has no Mermaid block.");
  return blocks.join("\n\n");
}

/** A piece of a file as a page shows it. A diagram has no text here, because it is shown drawn. */
export type Block =
  { kind: "heading"; text: string } | { kind: "paragraph"; text: string } | { kind: "diagram" };

const BLOCK = /^```mermaid\n[\s\S]*?\n```$|^# (?<heading>.+)$|^(?<paragraph>\S.*)$/gm;

/** Lists the title, the one-line paragraphs and the diagrams of an example, in the file's order. */
export function blocksOf(markdown: string): Block[] {
  return [...markdown.matchAll(BLOCK)].map(({ groups }) => {
    if (groups?.heading) return { kind: "heading", text: groups.heading };
    if (groups?.paragraph) return { kind: "paragraph", text: groups.paragraph };
    return { kind: "diagram" };
  });
}

/** One of Relay's lines: the command, with the space before it, and what follows. */
export type Command = { command: string; rest: string };

/** Splits a line that starts with one of Relay's commands. Any other line gives nothing. */
export function splitCommand(line: string): Command | undefined {
  const [, command, rest = ""] = /^(\s*%%@\w+)(.*)$/.exec(line) ?? [];
  return command === undefined ? undefined : { command, rest };
}
