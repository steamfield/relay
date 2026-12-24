/** `relay link` and `relay open`: put a file's diagrams in a Playground address. */

import { Effect } from "effect";
import { AppConfig } from "../config";
import { NoPlayground, NotLinkable, OpenFailed } from "../errors";
import { Host } from "../services/host";
import { Output } from "../services/output";
import { Source } from "../services/source";
import { accepted, author, markdown as compiler, link as links, unusable } from "./library";

/** Where Playground is. Empty until it has a public address. */
const builtInPlayground = "";

const isLocal = ({ protocol, hostname }: URL) =>
  protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname);

const playgroundAddress = Effect.fnUntraced(function* () {
  const { playgroundUrl = builtInPlayground } = yield* AppConfig;
  if (!playgroundUrl)
    return yield* new NoPlayground({
      message: "This build has no Playground address.",
      repair: "Set RELAY_PLAYGROUND_URL.",
    });
  const url = URL.parse(playgroundUrl);
  if (!url || (url.protocol !== "https:" && !isLocal(url)))
    return yield* new NoPlayground({
      message: `RELAY_PLAYGROUND_URL is "${playgroundUrl}", which isn’t an address Relay can link to.`,
      repair: "Use one that starts with https://, or http://localhost while testing.",
    });
  url.hash = "";
  return url.href;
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
  const { compileDocument } = yield* compiler;
  const { diagramsOf, encodeLink, LONG_LINK } = yield* links;
  // check selects diagrams the same way, so a link holds the ones it lists.
  const document = yield* accepted(compileDocument(markdown, { mode: "marker" }), unusable);
  const fragment = yield* accepted(
    yield* Effect.promise(() => encodeLink(diagramsOf(document))),
    unusable,
  );
  const url = `${playground}#${fragment}`;
  const long = url.length > LONG_LINK;
  if (long)
    yield* (yield* Output).note(
      `The link has ${url.length} characters, and some chat apps cut long links.`,
    );
  return { url, length: url.length, long };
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
