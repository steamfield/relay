/**
 * The three edits an agent makes to the checkout file, and the file at any moment of them. The lines
 * come from the page's own checkout example, so this section can't drift from the diagrams above it.
 */
import checkout from "../../diagrams/checkout.md?raw";

export type Revision = {
  title: string;
  /** What the lines it adds are for. */
  detail: string;
  lines: readonly string[];
};

/** The file at one moment, and the lines the latest edit has put in so far, counted from zero. */
export type Draft = { lines: string[]; added: { from: number; to: number } };

/** What the reader asks for in the demonstration. */
export const request = "Show what happens when the bank times out";

const OPENING = ["# Checkout", "", "```mermaid"];
const CLOSING = ["```"];

/** The lines of the example's main view. This file has one diagram, so it needs no view name. */
function mainView(): string[] {
  const block = /```mermaid\n([\s\S]*?)\n```/.exec(checkout)?.[1];
  if (!block) throw new Error("checkout.md has no Mermaid block.");
  return block.split("\n").filter((line) => !line.includes("%%@view"));
}

const lines = mainView();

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
    title: "Story",
    detail: "What gets sent, in order, and how each step ends.",
    lines: lines.slice(storyStart),
  },
];

/**
 * The file with every edit before `index` in place and that one typed up to `typed` characters.
 *
 * @param typed Leave it out for the whole edit.
 */
export function draftAt(index: number, typed?: number): Draft {
  const before = [...OPENING, ...revisions.slice(0, index).flatMap((revision) => revision.lines)];
  const edit = (revisions[index]?.lines ?? []).join("\n").slice(0, typed);
  const added = edit === "" ? [] : edit.split("\n");
  return {
    lines: [...before, ...added, ...CLOSING],
    added: { from: before.length, to: before.length + added.length },
  };
}
