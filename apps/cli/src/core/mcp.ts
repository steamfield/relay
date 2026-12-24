/** `relay mcp`: gives the MCP server a browser, the guides and a log, and serves it on stdio. */

import { Effect, FileSystem, Path } from "effect";
import { AppConfig } from "../config";
import { topics } from "../guide/topics";
import type { Shot } from "../platform/chrome";
import { CaptureError, capture } from "../platform/chrome";
import { Host } from "../services/host";
import { browserHere, browserStopped } from "./browser";

/** Loaded only here, so the other commands start without it. */
const loadServer = () =>
  Promise.all([import("../mcp/server"), import("../mcp/draw"), import("../platform/stdio")]);

const painter =
  (
    browser: () => ReturnType<typeof browserHere>,
    signal: AbortSignal,
    NoPicture: new (message: string) => Error,
  ) =>
  async (shot: Shot): Promise<Uint8Array> => {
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

export const mcp = Effect.fn("mcp")(function* () {
  const { env, playgroundUrl } = yield* AppConfig;
  const host = yield* Host;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const run = Effect.runPromiseWith(yield* Effect.context<never>());
  const [{ createServer }, { NoPicture }, { serveOnStdio }] = yield* Effect.promise(loadServer);
  const log = (record: object) => void host.logLine(JSON.stringify(record));

  yield* Effect.callback<void>((resume, signal) => {
    const drawing = new Set<Promise<unknown>>();
    const paint = painter(() => browserHere(env, host.platform), signal, NoPicture);
    const deps = {
      version: host.version,
      playgroundUrl,
      guide: (topic: keyof typeof topics) =>
        run(fs.readFileString(path.join(host.guides, topics[topic].file))),
      paint(shot: Shot) {
        const picture = paint(shot);
        const settled = picture.catch(() => {}).finally(() => drawing.delete(settled));
        drawing.add(settled);
        return picture;
      },
      log,
    };
    // The message can quote what the app sent, which may be the document.
    const onError = (error: Error) => log({ error: error.name });
    const serving = serveOnStdio(() => createServer(deps), onError, signal).then(async () => {
      await Promise.all(drawing);
      resume(Effect.void);
    });
    return Effect.promise(() => serving);
  });
});
