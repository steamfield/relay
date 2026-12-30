/** `relay check`: says what a file draws and what is wrong with it. */

import { Effect } from "effect";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { accepted, author, unusable } from "./library";

/** Checks a single file or stdin. */
export const check = Effect.fn("check")(function* (options: {
  file: string;
  width: number;
  strict: boolean;
}) {
  const source = yield* Source;
  const output = yield* Output;
  const { name, markdown } = yield* source.read(options.file);
  const { checkMarkdown, describe } = yield* author;
  const summary = yield* accepted(
    yield* Effect.promise(() => checkMarkdown(markdown, options.width, { plain: "warn" })),
    unusable,
  );
  const passed = summary.valid && !(options.strict && summary.findings.length > 0);
  yield* output.result({ file: name, passed, ...summary }, describe(name, summary), passed ? 0 : 1);
});
