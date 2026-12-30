/** `relay rename`: changes a part's ID everywhere a file means that part. */

import type { Diagnostic } from "@steamfield/relay";
import type { Edit, NamedPart } from "@steamfield/relay/author";
import type { Document } from "@steamfield/relay/markdown";
import { Effect, Option } from "effect";
import { Ambiguous, RenameRefused } from "../errors";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { adviseRename, choosePart } from "./choose-part";
import { accepted, author, markdown as markdownModule, unusable } from "./library";

interface Asked {
  file: string;
  part: string;
  next: string;
  line: Option.Option<number>;
}

/** Turns what the library found into a refusal that says where in the file it is. */
const refusedIn =
  (name: string) =>
  ({ message, repair, code, range }: Diagnostic) => {
    const where = range ? `${name}:${range.line} ` : "";
    return new RenameRefused({ message: where + message, repair, diagnostic: code });
  };

const choose = Effect.fn("choose")(function* (
  name: string,
  asked: Asked,
  document: Document,
  found: NamedPart[],
) {
  const line = Option.getOrUndefined(asked.line);
  const chosen = choosePart(name, asked.part, found, line);
  if ("part" in chosen) return chosen.part;
  const { problem, message } = chosen;
  if (problem === "unclear")
    return yield* Effect.fail(new Ambiguous({ message, repair: "Rerun with --line <n>." }));
  const advice = yield* Effect.promise(() =>
    adviseRename(document, asked.part, "Add --line <n>", line),
  );
  if ("error" in advice) return yield* Effect.fail(refusedIn(name)(advice.error));
  return yield* Effect.fail(new RenameRefused({ message, repair: advice.repair }));
});

/** Says where each edit was, in the words and places of the original file. */
function placesOf(markdown: string, edits: Edit[]) {
  return edits.map(({ range, text }) => ({
    line: range.line,
    column: range.column,
    from: markdown.slice(range.start, range.end),
    to: text,
  }));
}

function outcome({ part, next }: Asked, { length }: Edit[]): string {
  if (!length) return `${part} already has that ID. Nothing changed.`;
  return `Renamed ${part} to ${next} in ${length} place${length === 1 ? "" : "s"}.`;
}

export const rename = Effect.fn("rename")(function* (asked: Asked) {
  const source = yield* Source;
  const output = yield* Output;
  const { name, markdown } = yield* source.read(asked.file);
  const { partsNamed, renamePart } = yield* author;
  const { compileDocument } = yield* markdownModule;
  // check selects diagrams the same way, so both commands agree on what's in a file.
  const document = yield* accepted(compileDocument(markdown, { mode: "warn" }), unusable);
  const part = yield* choose(name, asked, document, partsNamed(document, asked.part));
  const renamed = yield* accepted(renamePart(document, part, asked.next), refusedIn(name));
  const value = { file: name, edits: placesOf(markdown, renamed.edits) };
  const text = outcome(asked, renamed.edits);
  if (asked.file === "-") {
    yield* output.document({ ...value, markdown: renamed.markdown }, renamed.markdown);
    return yield* output.note(text);
  }
  if (renamed.edits.length) yield* source.replace(asked.file, markdown, renamed.markdown);
  yield* output.result(value, text);
});
