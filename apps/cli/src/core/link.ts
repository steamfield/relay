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

/** Fails unless every diagram in the file draws, because the person opening the link can't fix it. */
const checked = Effect.fnUntraced(function* (file: string) {
  const { name, markdown } = yield* (yield* Source).read(file);
  const { checkMarkdown } = yield* author;
  const summary = yield* accepted(yield* Effect.promise(() => checkMarkdown(markdown)), unusable);
  const errors = summary.findings.filter(({ severity }) => severity === "error").length;
  if (errors)
    return yield* new NotLinkable({
      message: `${name} has ${errors} error${errors === 1 ? "" : "s"}.`,
      repair: `Run relay check ${file}.`,
    });
  if (!summary.valid)
    return yield* new NotLinkable({
      message: `${name} has no Relay diagram.`,
      repair: "Add %%@relay 1 to a mermaid fence.",
    });
  return markdown;
});

const makeLink = Effect.fnUntraced(function* (file: string) {
  const playground = yield* playgroundAddress();
  const markdown = yield* checked(file);
  const made = yield* accepted(yield* Effect.promise(() => linkTo(playground, markdown)), unusable);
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
