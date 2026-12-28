/** Starts a local preview and keeps its resources until the command stops. */
import type { ThemeName } from "@steamfield/relay/author";
import { Effect, Option } from "effect";
import { InputError } from "../errors";
import { pageFiles } from "../platform/preview";
import { previewFiles } from "../preview/files";
import { listen } from "../preview/server";
import { Host } from "../services/host";
import { Output } from "../services/output";

/** Prints the address once, before waiting for Ctrl-C. */
export const preview = Effect.fn("preview")(function* ({
  paths,
  port,
  noOpen,
  theme,
}: {
  paths: readonly string[];
  port: number;
  noOpen: boolean;
  theme: Option.Option<ThemeName>;
}) {
  const host = yield* Host;
  const output = yield* Output;
  const files = yield* previewFiles(paths);
  const page = yield* Effect.tryPromise({
    try: () => pageFiles(host.previewPage, Option.getOrUndefined(theme)),
    catch: (cause) =>
      new InputError({
        message: "The preview page is missing or unreadable.",
        repair: "Build the preview page or reinstall Relay.",
        cause,
      }),
  });
  const server = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => listen(files, page, port, host.heartbeatMs),
      catch: (cause) =>
        new InputError({
          message: `Relay could not start the preview${port ? ` on port ${port}` : ""}.`,
          repair: "Check folder permissions and try another port.",
          cause,
        }),
    }),
    (server) => Effect.promise(() => server.close()),
  );
  const json = output.json;
  yield* output.result({ url: server.url }, server.url);
  yield* output.flush;
  // The address is the entire JSON response, including when Ctrl-C interrupts the wait.
  yield* output.setJson(false);
  host.previewReady();
  if (!noOpen)
    yield* Effect.tryPromise(() => host.openUrl(server.url)).pipe(
      Effect.catch(() =>
        Effect.sync(() => {
          if (!json)
            host.logLine("Relay could not open your browser. Open the printed address yourself.");
        }),
      ),
      Effect.forkScoped,
    );
  const cause = yield* Effect.promise(() => server.failed);
  return yield* new InputError({
    message: "Relay stopped watching a folder.",
    repair: "Check its permissions and restart the preview.",
    cause,
  });
}, Effect.scoped);
