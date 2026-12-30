/** Picks the part that was meant, and says how to name one when a rename finds none. */

import type { Diagnostic } from "@steamfield/relay";
import type { NamedPart } from "@steamfield/relay/author";
import type { Document } from "@steamfield/relay/markdown";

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

/** A path as an author writes it, and the line its diagram starts on. */
interface Place {
  path: string;
  line: number;
}

/** What to tell someone whose part wasn't found: an error in the document, or how to name the part. */
type RenameAdvice = { error: Diagnostic } | { repair: string };

/** Lists each path once, with every line it starts on. */
function listed(places: Place[]): string {
  const paths = Map.groupBy(places, ({ path }) => path);
  return Array.from(paths, ([path, shared]) => {
    const lines = new Intl.ListFormat("en").format(shared.map(({ line }) => String(line)));
    return `${path} (line${shared.length === 1 ? "" : "s"} ${lines})`;
  }).join(", ");
}

/** Finds the parts that a bare ID, or a path with the wrong diagram, could have meant. */
async function partsMeant(document: Document, asked: string): Promise<Place[]> {
  const { renamePart } = await import("@steamfield/relay/author");
  const { spelledPath } = await import("@steamfield/relay/source");
  // A stored path escapes the dots inside an ID, which encodeURIComponent leaves alone.
  const spelledId = (id: string) => spelledPath(encodeURIComponent(id).replaceAll(".", "%2E"));
  const isMeant = (id: string) =>
    asked === id || asked === spelledId(id) || asked.endsWith(`.${spelledId(id)}`);
  // Keeping the same ID changes nothing, so this only asks whether the part can be renamed.
  const canRename = (root: number, view: string, id: string) =>
    renamePart(document, { root, view, id }, id).ok;
  return document.roots.flatMap(({ views }, root) =>
    views.flatMap(({ path, fence, nodes, groups }) =>
      [...nodes, ...groups]
        .filter(({ id }) => isMeant(id) && canRename(root, path, id))
        .map(({ id }) => ({ path: `${spelledPath(path)}.${spelledId(id)}`, line: fence.line })),
    ),
  );
}

/**
 * Says how to recover when a rename names a part whose diagram isn't in the document.
 *
 * @param lineAdvice - How the caller takes a line, as an instruction such as "Add --line <n>".
 */
export async function adviseRename(
  document: Document,
  asked: string,
  lineAdvice: string,
  line?: number,
): Promise<RenameAdvice> {
  // The diagram that was meant can be one with an error, which has no path to find.
  const error = document.diagnostics.find(({ severity }) => severity === "error");
  if (error) return { error };
  if (!document.roots.length) {
    const warning = document.diagnostics.find(({ code }) => code.startsWith("E_"));
    if (warning) return { error: warning };
    return {
      repair: "The document has no mermaid fence with a diagram that Relay draws. Add one.",
    };
  }

  const { spelledPath } = await import("@steamfield/relay/source");
  const diagrams = document.roots.flatMap(({ views }) =>
    views.map(({ path, fence }) => ({ path: spelledPath(path), line: fence.line })),
  );
  const parts = await partsMeant(document, asked);
  const { partsNamed } = await import("@steamfield/relay/author");
  const places = parts.length ? parts : diagrams;
  const selected = places.filter((place) => place.line === line);
  const names = listed(selected.length ? selected : places);
  const advice = parts.length
    ? `Use ${names}.`
    : `Write a part as its diagram’s path, a dot and its ID. The paths are: ${names}.`;
  if (selected.length) return { repair: advice };
  // Selection resolves the view before it checks whether that view contains the ID.
  const repeats = parts.length
    ? parts.some(({ path }) => partsNamed(document, path).length > 1)
    : new Set(diagrams.map(({ path }) => path)).size < diagrams.length;
  return {
    repair: repeats ? `${advice} ${lineAdvice} to pick the diagram that starts there.` : advice,
  };
}
