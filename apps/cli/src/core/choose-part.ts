/** Picks the part that was meant, since two diagrams in a file can have the same path. */

import type { NamedPart } from "@steamfield/relay/author";

type Choice = { part: NamedPart } | { problem: "missing" | "unclear"; message: string };

/** @param line - Where the diagram starts, when the person or model said so. */
export function choosePart(name: string, path: string, found: NamedPart[], line?: number): Choice {
  const matching = line === undefined ? found : found.filter((part) => part.line === line);
  const [part] = matching;
  if (part && matching.length === 1) return { part };
  if (!found.length)
    return { problem: "missing", message: `${name} has no part ${path.toWellFormed()}.` };
  const lines = new Intl.ListFormat("en").format(found.map((each) => String(each.line)));
  const message =
    found.length === 1
      ? `The diagram with that path starts on line ${lines} of ${name}.`
      : `Diagrams with that path start on lines ${lines} of ${name}.`;
  return { problem: "unclear", message };
}
