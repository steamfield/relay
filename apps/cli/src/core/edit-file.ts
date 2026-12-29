/** Reads and replaces the document for relay extract and relay add. */

import { Effect } from "effect";
import { Ambiguous, EditRefused } from "../errors";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { editDocument, type Request } from "./edits";
import { accepted, markdown as markdownModule, unusable } from "./library";

/** Writes a successful edit back to its file, or prints the document when reading stdin. */
export const editFile = Effect.fn("editFile")(function* (file: string, asked: Request) {
  const source = yield* Source;
  const output = yield* Output;
  const { name, markdown } = yield* source.read(file);
  const { compileDocument } = yield* markdownModule;
  const document = yield* accepted(compileDocument(markdown, { mode: "warn" }), unusable);
  const change = yield* Effect.promise(() => editDocument(document, name, asked));
  if ("ambiguous" in change)
    return yield* new Ambiguous({ message: change.ambiguous, repair: "Rerun with --line <n>." });
  const edited = yield* accepted(change, ({ message, repair, code, range }) => {
    const where = range ? `${name}:${range.line} ` : "";
    return new EditRefused({ message: where + message, repair, diagnostic: code });
  });
  const edits = edited.edits.map(({ range, text }) => ({
    line: range.line,
    column: range.column,
    from: markdown.slice(range.start, range.end),
    to: text,
  }));
  const value = { file: name, ...edited.details, edits };
  if (file === "-") {
    yield* output.document({ ...value, markdown: edited.markdown }, edited.markdown);
    return yield* output.note(edited.report);
  }
  yield* source.replace(file, markdown, edited.markdown);
  yield* output.result(value, edited.report);
});
