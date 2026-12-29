/** Edits a compiled document and describes the change for both the command and MCP. */

import type { Result } from "@steamfield/relay";
import type { AddedView, Edited, Extraction, Inside } from "@steamfield/relay/author";
import type { Document } from "@steamfield/relay/markdown";
import { choosePart } from "./choose-part";

/** Diagram types that can go inside a part. */
export const insideTypes = ["flowchart", "sequence", "state", "er", "class"] as const;

/** The line identifies the run when several share the requested path. */
export type Request = { line?: number } & (
  | { view: string; parts: string[]; id: string; label?: string }
  | ({ part: string } & Inside)
);

interface Change extends Edited {
  report: string;
  details:
    | Pick<Extraction, "view" | "crossing" | "merged">
    | { view: string; line: number; select: { line: number; column: number; text: string } };
}

function moved({ markdown, edits, view, parts, crossing, merged }: Extraction): Change {
  const { length } = parts;
  const lines = [`Moved ${length} part${length === 1 ? "" : "s"} into ${view}.`];
  for (const { from, to, label, now } of crossing) {
    const words = label ? ` “${label}”` : "";
    lines.push(`${from} → ${to}${words} is now ${now.from} → ${now.to}.`);
  }
  for (const { count, from, to } of merged)
    lines.push(`${count} links from ${from} to ${to} became one.`);
  return { markdown, edits, report: lines.join("\n"), details: { view, crossing, merged } };
}

function added({ markdown, edits, view, select }: AddedView, line: number): Change {
  const text = markdown.slice(select.start, select.end);
  return {
    markdown,
    edits,
    report: `Added ${view} on line ${line}. Replace “${text}” on line ${select.line}.`,
    details: { view, line, select: { line: select.line, column: select.column, text } },
  };
}

/** The parent can gain a name and extra lines before the new fence. */
async function describeAddition(inside: AddedView, root: number): Promise<Result<Change>> {
  const { compileDocument } = await import("@steamfield/relay/markdown");
  const after = compileDocument(inside.markdown, { mode: "warn" });
  if (!after.ok) return after;
  const view = after.value.roots[root]?.views.find(({ path }) => path === inside.view);
  if (!view) throw new Error("The new diagram is missing from the edited document.");
  return { ok: true, value: added(inside, view.fence.line) };
}

function missing(document: Document, asked: Request, message: string): Result<never> {
  // The diagram that was meant can be one with an error, which has no path to find.
  const errors = document.diagnostics.filter(({ code }) => code.startsWith("E_"));
  if (errors.length) return { ok: false, diagnostics: errors };
  const paths = document.roots.flatMap((root) => root.views.map(({ path }) => path));
  const names = [...new Set(paths)];
  const shared =
    names.length < paths.length ? " Add the line it starts on when two share a path." : "";
  const known = names.length
    ? `Use one of: ${names.join(", ")}.${shared}`
    : "Check the document. Its report says why nothing was drawn.";
  const problem =
    "view" in asked
      ? { message: `There is no diagram called ${asked.view.toWellFormed()}.`, repair: known }
      : {
          message,
          repair: `Write a part as its diagram’s path, a dot and its ID. For the diagram: ${known}`,
        };
  return { ok: false, diagnostics: [{ code: "E_REFERENCE", severity: "error", ...problem }] };
}

/**
 * Applies one request without laying out the diagrams or touching the source file.
 * @throws {Error} If an accepted addition has no matching view in the edited document.
 */
export async function editDocument(
  document: Document,
  name: string,
  asked: Request,
): Promise<Result<Change> | { ambiguous: string }> {
  const { addInside, extractParts, partsNamed } = await import("@steamfield/relay/author");
  const path = "view" in asked ? asked.view : asked.part;
  // partsNamed matches the view alone. A fixed final ID lets it read either spelling of a view path.
  const found = partsNamed(document, "view" in asked ? `${path}.part` : path);
  const chosen = choosePart(name, path, found, asked.line);
  if ("problem" in chosen) {
    if (chosen.problem === "unclear") return { ambiguous: chosen.message };
    return missing(document, asked, chosen.message);
  }
  if ("part" in asked) {
    const { type, neighbors } = asked;
    const inside = addInside(document, chosen.part, { type, neighbors });
    return inside.ok ? describeAddition(inside.value, chosen.part.root) : inside;
  }
  const { root, view } = chosen.part;
  const { parts, id, label } = asked;
  const extracted = extractParts(document, { root, view, parts, into: { id, label } });
  if (!extracted.ok) return extracted;
  return { ok: true, value: moved(extracted.value) };
}
