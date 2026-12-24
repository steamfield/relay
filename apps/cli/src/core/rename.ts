/** `relay rename`: changes a part's ID everywhere a file means that part. */

import { Effect, Option } from "effect";
import type { Edit, NamedPart } from "relay-diagrams/author";
import { Ambiguous, RenameRefused } from "../errors";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { choosePart } from "./choose-part";
import { accepted, author, markdown as markdownModule, unusable } from "./library";

interface Asked {
  file: string;
  part: string;
  next: string;
  line: Option.Option<number>;
}

function choose(name: string, asked: Asked, found: NamedPart[]) {
  const chosen = choosePart(name, asked.part, found, Option.getOrUndefined(asked.line));
  if ("part" in chosen) return Effect.succeed(chosen.part);
  if (chosen.problem === "missing")
    return Effect.fail(
      new RenameRefused({
        message: chosen.message,
        repair: `Write a part as its diagram’s path, a dot and its ID, such as shop.orders. relay check ${asked.file} lists the paths.`,
      }),
    );
  return Effect.fail(new Ambiguous({ message: chosen.message, repair: "Rerun with --line <n>." }));
}

/** Says where each edit was, in the words and places of the original file. */
function placesOf(markdown: string, edits: Edit[]) {
  return edits.map(({ range, text }) => ({
    line: range.line,
    column: range.start - markdown.lastIndexOf("\n", range.start - 1),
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
  const document = yield* accepted(compileDocument(markdown, { mode: "marker" }), unusable);
  const part = yield* choose(name, asked, partsNamed(document, asked.part));
  const renamed = yield* accepted(renamePart(document, part, asked.next), (found) => {
    const { message, repair, code, range } = found;
    const where = range ? `${name}:${range.line} ` : "";
    return new RenameRefused({ message: where + message, repair, diagnostic: code });
  });
  const value = { file: name, edits: placesOf(markdown, renamed.edits) };
  const text = outcome(asked, renamed.edits);
  if (asked.file === "-") {
    yield* output.document({ ...value, markdown: renamed.markdown }, renamed.markdown);
    return yield* output.note(text);
  }
  if (renamed.edits.length) yield* source.replace(asked.file, markdown, renamed.markdown);
  yield* output.result(value, text);
});
