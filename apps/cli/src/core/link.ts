/** `relay link` and `relay open`: put a file's diagrams in a Playground address. */

import { Effect, Option } from "effect";
import { AppConfig } from "../config";
import { NoPlayground, NotLinkable, OpenFailed } from "../errors";
import { Host } from "../services/host";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { accepted, author, publish, unusable } from "./library";
import { linkTo, playgroundAt } from "./playground";

const playgroundAddress = Effect.fnUntraced(function* () {
  const { playgroundUrl } = yield* AppConfig;
  const playground = playgroundAt(playgroundUrl);
  if ("url" in playground) return playground.url;
  return yield* new NoPlayground(playground);
});

interface Asked {
  file: string;
  view: Option.Option<string>;
  step: Option.Option<string>;
}

/** Requires a drawable diagram and no errors in marked fences. */
const checked = Effect.fnUntraced(function* (asked: Asked) {
  const { file } = asked;
  const { name, markdown } = yield* (yield* Source).read(file);
  const { chooseView, summarize } = yield* author;
  const { prepareDocument } = yield* publish;
  const prepared = yield* accepted(
    yield* Effect.promise(() => prepareDocument(markdown, { plain: "warn" })),
    unusable,
  );
  const summary = summarize(prepared);
  const errors = summary.findings.filter(({ severity }) => severity === "error").length;
  if (errors)
    return yield* new NotLinkable({
      message: `${name} has ${errors} error${errors === 1 ? "" : "s"}.`,
      repair: `Run relay check ${file}.`,
    });
  if (summary.skipped.length && !summary.diagrams.length)
    return yield* new NotLinkable({
      message: `Relay can’t draw the diagrams in ${name}.`,
      repair: `Run relay check ${file}.`,
    });
  if (!summary.diagrams.length)
    return yield* new NotLinkable({
      message: `${name} has no Relay diagram.`,
      repair: "Add a mermaid fence with a diagram Relay draws.",
    });
  const view = Option.getOrUndefined(asked.view);
  const step = Option.getOrUndefined(asked.step);
  const chosen = yield* accepted(
    chooseView(prepared.roots, { view, step }),
    ({ code, message, repair }) => new NotLinkable({ message, repair, diagnostic: code }),
  );
  const destination = view === undefined && step === undefined ? undefined : { view: chosen, step };
  return { name, markdown, findings: summary.findings, destination };
});

const makeLink = Effect.fnUntraced(function* (asked: Asked) {
  const playground = yield* playgroundAddress();
  const { name, markdown, findings, destination } = yield* checked(asked);
  const made = yield* accepted(
    yield* Effect.promise(() => linkTo(playground, markdown, findings, destination)),
    unusable,
  );
  const output = yield* Output;
  const { skippedLine } = yield* author;
  for (const skipped of made.omitted) {
    const { repair } = skipped;
    yield* output.note(skippedLine(name, skipped) + (repair ? ` ${repair}` : ""));
  }
  if (made.long)
    yield* output.note(
      `The link has ${made.length} characters, and some chat apps cut long links.`,
    );
  return made;
});

/** Prints an address for the selected diagrams. */
export const link = Effect.fn("link")(function* (asked: Asked) {
  const made = yield* makeLink(asked);
  yield* (yield* Output).result(made, made.url);
});

/** Opens the same address that link would print. */
export const open = Effect.fn("open")(function* (asked: Asked) {
  const made = yield* makeLink(asked);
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
