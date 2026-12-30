/** Checks documents one at a time and reports findings across the whole selection. */

import type { Summary } from "@steamfield/relay/author";
import { Effect, Result } from "effect";
import { Finder } from "../services/finder";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { check } from "./check";
import { accepted, author, unusable } from "./library";

type Entry = { file: string } & (
  | Summary
  | { error: { message: string; repair: string; diagnostic?: string } }
);

const noDiagrams =
  "No recognized diagrams found. Check the paths or add a mermaid fence with a diagram Relay draws.";

const readSummary = Effect.fnUntraced(function* (file: string, width: number) {
  const { markdown } = yield* (yield* Source).read(file);
  const { checkMarkdown } = yield* author;
  // Blank files in a folder count as documents without a diagram.
  const document = markdown.trim() ? markdown : "#";
  return yield* accepted(
    yield* Effect.promise(() => checkMarkdown(document, width, { plain: "warn" })),
    unusable,
  );
});

const entryFor = Effect.fnUntraced(function* (file: string, width: number) {
  const summary = yield* Effect.result(readSummary(file, width));
  if (Result.isSuccess(summary)) return { file, ...summary.success };
  const { message, repair, diagnostic } = summary.failure;
  return { file, error: { message, repair, ...(diagnostic && { diagnostic }) } };
});

function report(files: Entry[]) {
  const totals = { files: files.length, diagrams: 0, errors: 0, warnings: 0 };
  let hasDiagram = false;
  for (const entry of files) {
    if ("error" in entry) {
      totals.errors++;
      continue;
    }
    hasDiagram ||= entry.valid;
    for (const views of entry.diagrams) totals.diagrams += views.length;
    for (const finding of entry.findings) {
      if (finding.severity === "error") totals.errors++;
      else totals.warnings++;
    }
  }
  return {
    version: 1,
    valid: hasDiagram && !totals.errors,
    ...(!hasDiagram && !totals.errors && { message: noDiagrams }),
    files,
    totals,
  };
}

function describeMany(
  { files, totals, message }: ReturnType<typeof report>,
  describe: typeof import("@steamfield/relay/author").describe,
) {
  const lines: string[] = [];
  for (const entry of files) {
    if ("error" in entry) lines.push(`${entry.file}: ${entry.error.message} ${entry.error.repair}`);
    else if (entry.findings.length || entry.skipped.length) lines.push(describe(entry.file, entry));
  }
  if (message) lines.push(message);
  const counts = Object.entries(totals).map(
    ([word, count]) => `${count} ${count === 1 ? word.slice(0, -1) : word}`,
  );
  return [...lines, `${counts.join(", ")}.`].join("\n\n");
}

/** Keeps the single-file report for a path named outright or stdin. */
export const checkMany = Effect.fn("checkMany")(function* (options: {
  paths: readonly string[];
  width: number;
  strict: boolean;
}) {
  const finder = yield* Finder;
  const [file] = options.paths;
  if (
    file !== undefined &&
    options.paths.length === 1 &&
    (file === "-" || (yield* finder.isFile(file)))
  )
    return yield* check({ ...options, file });
  const paths = yield* finder.find(options.paths);
  const files = yield* Effect.forEach(paths, (file) => entryFor(file, options.width), {
    concurrency: 1,
  });
  const summary = report(files);
  const passed = summary.valid && !(options.strict && summary.totals.warnings);
  const { describe } = yield* author;
  yield* (yield* Output).result(
    { passed, ...summary },
    describeMany(summary, describe),
    passed ? 0 : 1,
  );
});
