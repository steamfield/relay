/** `relay rename`: changes a part's ID everywhere a file means that part. */

import { Effect, Option } from "effect";
import type { Edit, NamedPart } from "relay-diagrams/author";
import { Ambiguous, RenameRefused } from "../errors";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { accepted, author, markdown as markdownModule, unusable } from "./library";

interface Asked {
  file: string;
  part: string;
  next: string;
  line: Option.Option<number>;
}

const lines = (parts: NamedPart[]) =>
  new Intl.ListFormat("en").format(parts.map((part) => String(part.line)));

/** Picks the one diagram that was meant. Two in a file can have the same path. */
function choose(name: string, asked: Asked, found: NamedPart[]) {
  const line = Option.getOrUndefined(asked.line);
  const matching = line === undefined ? found : found.filter((part) => part.line === line);
  const [part] = matching;
  if (part && matching.length === 1) return Effect.succeed(part);
  if (!found.length)
    return Effect.fail(
      new RenameRefused({
        message: `${name} has no part ${asked.part}.`,
        repair: `Write a part as its diagram’s path, a dot and its ID, such as shop.orders. relay check ${asked.file} lists the paths.`,
      }),
    );
  const several = `Diagrams with that path start on lines ${lines(found)}`;
  return Effect.fail(
    new Ambiguous({
      message:
        found.length === 1
          ? `The diagram with that path starts on line ${lines(found)}.`
          : `${several} of ${name}.`,
      repair: "Rerun with --line <n>.",
    }),
  );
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
