/** `relay link` and `relay open`: put a file's diagrams in a Playground address. */

import { Effect } from "effect";
import { AppConfig } from "../config";
import { NoPlayground, NotLinkable, OpenFailed } from "../errors";
import { Host } from "../services/host";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { accepted, author, unusable } from "./library";
import { linkTo, playgroundAt } from "./playground";

const playgroundAddress = Effect.fnUntraced(function* () {
  const { playgroundUrl } = yield* AppConfig;
  const playground = playgroundAt(playgroundUrl);
  if ("url" in playground) return playground.url;
  return yield* new NoPlayground(playground);
});

/** Requires a drawable diagram and no errors in marked fences. */
const checked = Effect.fnUntraced(function* (file: string) {
  const { name, markdown } = yield* (yield* Source).read(file);
  const { checkMarkdown } = yield* author;
  const summary = yield* accepted(
    yield* Effect.promise(() => checkMarkdown(markdown, undefined, { plain: "warn" })),
    unusable,
  );
  const errors = summary.findings.filter(({ severity }) => severity === "error").length;
  if (errors)
    return yield* new NotLinkable({
      message: `${name} has ${errors} error${errors === 1 ? "" : "s"}.`,
      repair: `Run relay check ${file}.`,
    });
  if (summary.valid && !summary.diagrams.length)
    return yield* new NotLinkable({
      message: `Relay can’t draw the diagrams in ${name}.`,
      repair: `Run relay check ${file}.`,
    });
  if (!summary.diagrams.length)
    return yield* new NotLinkable({
      message: `${name} has no Relay diagram.`,
      repair: "Add a mermaid fence with a diagram Relay draws.",
    });
  return { markdown, findings: summary.findings };
});

const makeLink = Effect.fnUntraced(function* (file: string) {
  const playground = yield* playgroundAddress();
  const { markdown, findings } = yield* checked(file);
  const { omitted, ...made } = yield* accepted(
    yield* Effect.promise(() => linkTo(playground, markdown, findings)),
    unusable,
  );
  if (omitted)
    yield* (yield* Output).note(
      `Left out ${omitted} diagram${omitted === 1 ? "" : "s"} that Relay can’t draw.`,
    );
  if (made.long)
    yield* (yield* Output).note(
      `The link has ${made.length} characters, and some chat apps cut long links.`,
    );
  return made;
});

export const link = Effect.fn("link")(function* ({ file }: { file: string }) {
  const made = yield* makeLink(file);
  yield* (yield* Output).result(made, made.url);
});

export const open = Effect.fn("open")(function* ({ file }: { file: string }) {
  const made = yield* makeLink(file);
  const { openUrl } = yield* Host;
  yield* Effect.tryPromise({
    try: () => openUrl(made.url),
    catch: () =>
      new OpenFailed({
        message: "Relay could not open your browser.",
        repair: `Open this yourself: ${made.url}`,
      }),
  });
  yield* (yield* Output).result(made, `Opened ${made.url}`);
});
