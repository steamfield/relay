/**
 * The three edits that make the checkout file, and the file after each of them. The lines come from the page's own checkout example, so this section can't drift from the diagrams above it.
 */
import checkout from "../../diagrams/checkout.md?raw";
import { firstDiagram } from "../../diagrams/source";
import type { Draft } from "../../live/editor";

export type Revision = {
  title: string;
  /** What the lines it adds are for. */
  detail: string;
  lines: readonly string[];
};

const OPENING = ["# Checkout", "", "```mermaid"];
const CLOSING = ["```"];

/** The example's first diagram. It is the only one in this file, so it needs no view name. */
const lines = firstDiagram(checkout).filter((line) => !line.includes("%%@view"));

function lineWith(command: string): number {
  const found = lines.findIndex((line) => line.includes(command));
  if (found < 0) throw new Error(`checkout.md has no ${command} line.`);
  return found;
}

// The blank line above the first command arrives with it.
const kindsStart = lineWith("%%@relay") - 1;
const storyStart = lineWith("%%@poster");

export const revisions: readonly Revision[] = [
  {
    title: "Flowchart",
    detail: "Plain Mermaid: the parts and their links.",
    lines: lines.slice(0, kindsStart),
  },
  {
    title: "Parts",
    detail: "What each part is, such as a client or a worker.",
    lines: lines.slice(kindsStart, storyStart),
  },
  {
    title: "Steps",
    detail: "What gets sent, in order, and each part’s state afterwards.",
    lines: lines.slice(storyStart),
  },
];

/** The file after the edit at `index`, which is marked as the latest. */
export function draftAt(index: number): Draft {
  const before = [...OPENING, ...revisions.slice(0, index).flatMap((revision) => revision.lines)];
  const added = revisions[index]?.lines ?? [];
  return {
    lines: [...before, ...added, ...CLOSING],
    added: { from: before.length, to: before.length + added.length },
  };
}
