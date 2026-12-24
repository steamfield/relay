/** `relay mcp`: gives the MCP server a browser, the guides and a log, and serves it on stdio. */

import { Effect, FileSystem, Path } from "effect";
import { AppConfig } from "../config";
import { Usage } from "../errors";
import { topics } from "../guide/topics";
import type { Shot } from "../platform/chrome";
import { CaptureError, capture } from "../platform/chrome";
import { Host } from "../services/host";
import { Output } from "../services/output";
import { browserHere, browserStopped } from "./browser";

/** Loaded only here, so the other commands start without it. */
const loadServer = () =>
  Promise.all([import("../mcp/server"), import("../mcp/draw"), import("../platform/stdio")]);

const painter =
  (browser: () => ReturnType<typeof browserHere>, NoPicture: new (message: string) => Error) =>
  async (shot: Shot, signal: AbortSignal): Promise<Uint8Array> => {
    const found = await browser();
    if (typeof found !== "string") throw new NoPicture(`${found.message} ${found.repair}`);
    let picture: Uint8Array | undefined;
    const keep = async (_name: string, png: Uint8Array) => {
      picture = png;
    };
    try {
      await capture(found, [shot], keep, { signal });
    } catch (error) {
      if (!(error instanceof CaptureError)) throw error;
      throw new NoPicture(`${browserStopped(error)}. A sandbox may be blocking it.`);
    }
    if (!picture) throw new Error("The browser finished without a picture.");
    return picture;
  };

/** Runs one at a time, in the order they were asked for, so a busy app can't start a browser for each. */
function inTurn<A extends unknown[], B>(work: (...args: A) => Promise<B>) {
  let last: Promise<unknown> = Promise.resolve();
  return {
    run(...args: A): Promise<B> {
      const result = last.then(() => work(...args));
      last = result.catch(() => {});
      return result;
    },
    idle: () => last,
  };
}

export const mcp = Effect.fn("mcp")(function* () {
  if ((yield* Output).json)
    return yield* new Usage({
      message: "relay mcp speaks its own protocol and has no --json.",
      repair: "Leave it out.",
    });
  const { env, playgroundUrl } = yield* AppConfig;
  const host = yield* Host;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const run = Effect.runPromiseWith(yield* Effect.context<never>());
  const [{ createServer }, { NoPicture }, { serveOnStdio }] = yield* Effect.promise(loadServer);
  const log = (record: object) => void host.logLine(JSON.stringify(record));

  yield* Effect.callback<void>((resume, signal) => {
    const closed = new AbortController();
    const painting = inTurn(painter(() => browserHere(env, host.platform), NoPicture));
    const deps = {
      version: host.version,
      playgroundUrl,
      guide: (topic: keyof typeof topics) =>
        run(fs.readFileString(path.join(host.guides, topics[topic].file))),
      paint: (shot: Shot, cancelled: AbortSignal) =>
        painting.run(shot, AbortSignal.any([closed.signal, cancelled])),
      log,
    };
    // The message can quote what the app sent, which may be the document.
    const onError = (error: Error) => log({ error: error.name });
    const serving = serveOnStdio(() => createServer(deps), onError, signal).then(() => {
      // Nobody is left to see a picture that isn't finished.
      closed.abort();
      return painting.idle();
    });
    serving.then(
      () => resume(Effect.void),
      (error) => resume(Effect.die(error)),
    );
    return Effect.promise(() => serving);
  });
});
