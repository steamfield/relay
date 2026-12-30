/** `relay sheet`: draws every diagram of a file on one page, and saves a picture of each. */

import type { Picture, ThemeName } from "@steamfield/relay/author";
import { Effect, FileSystem, Path } from "effect";
import { AppConfig } from "../config";
import { BrowserFailed, BrowserMissing, InputError } from "../errors";
import { CaptureError, capture } from "../platform/chrome";
import { withThemeFont } from "../platform/theme-font";
import { replaceFile } from "../services/files";
import { Host } from "../services/host";
import { Output } from "../services/output";
import { notWritten, Source } from "../services/source";
import { browserHere, browserStopped } from "./browser";
import { accepted, author, publish, unusable } from "./library";

interface Asked {
  file: string;
  out: string;
  png: boolean;
  width: number;
  phone: boolean;
  theme: ThemeName;
  mode: "light" | "dark";
}

const noPngs = "No PNGs were written. Existing PNGs are unchanged.";

/** Decides whether the command did what was asked, which a valid document alone doesn't settle. */
function outcomeOf(valid: boolean, pngRequested: boolean, pictureCount: number) {
  const pngMessage = pngRequested && pictureCount === 0 ? noPngs : undefined;
  return { passed: valid && !pngMessage, pngRequested, ...(pngMessage && { pngMessage }) };
}

const browserFailed = (page: string, total: number, error: CaptureError) =>
  new BrowserFailed({
    message: `${browserStopped(error)}, after ${error.saved} of ${total} pictures. The page is at ${page}.`,
    repair: "A sandbox may be blocking it. Run this outside the sandbox, or open the page.",
  });

const chosenBrowser = Effect.fnUntraced(function* (page: string) {
  const { env } = yield* AppConfig;
  const { platform } = yield* Host;
  const found = yield* Effect.promise(() => browserHere(env, platform));
  if (typeof found === "string") return found;
  const { message, repair } = found;
  return yield* new BrowserMissing({ message: `${message} The page is at ${page}.`, repair });
});

/** Runs the browser, and when interrupted waits until it's gone. */
const photograph = (
  browser: string,
  pictures: Picture[],
  save: (name: string, png: Uint8Array) => Promise<void>,
) =>
  Effect.callback<void, unknown>((resume, signal) => {
    const running = capture(browser, pictures, save, { signal }).then(
      () => resume(Effect.void),
      (error) => resume(Effect.fail(error)),
    );
    return Effect.promise(() => running);
  });

const savePictures = Effect.fnUntraced(function* (
  page: string,
  folder: string,
  pictures: Picture[],
) {
  const path = yield* Path.Path;
  const browser = yield* chosenBrowser(page);
  const run = Effect.runPromiseWith(yield* Effect.context<FileSystem.FileSystem | Path.Path>());
  yield* photograph(browser, pictures, (name, png) =>
    run(
      replaceFile(path.join(folder, name), png).pipe(
        Effect.asVoid,
        Effect.mapError(notWritten(name)),
      ),
    ),
  ).pipe(
    Effect.catch((error): Effect.Effect<never, BrowserFailed | InputError> => {
      if (error instanceof CaptureError)
        return Effect.fail(browserFailed(page, pictures.length, error));
      return error instanceof InputError ? Effect.fail(error) : Effect.die(error);
    }),
  );
});

export const sheet = Effect.fn("sheet")(function* (asked: Asked) {
  const source = yield* Source;
  const output = yield* Output;
  const host = yield* Host;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { name, markdown } = yield* source.read(asked.file);
  const { describe, renderSheet, summarize } = yield* author;
  const { prepareDocument } = yield* publish;
  const prepared = yield* accepted(
    yield* Effect.promise(() =>
      prepareDocument(markdown, { width: asked.width, plain: "warn", theme: asked.theme }),
    ),
    unusable,
  );
  const layout = asked.phone ? "compact" : "wide";
  const drawn = yield* accepted(
    renderSheet(prepared.roots, { layout, mode: asked.mode, column: asked.width }),
    unusable,
  );
  const { html, pictures } = yield* Effect.promise(async () => ({
    html: await withThemeFont(drawn.html),
    pictures: await Promise.all(
      drawn.pictures.map(async (shot) => ({ ...shot, html: await withThemeFont(shot.html) })),
    ),
  }));

  const folder = path.resolve(host.cwd, asked.out);
  const page = path.join(asked.out, "index.html");
  yield* fs
    .makeDirectory(folder, { recursive: true })
    .pipe(
      Effect.andThen(replaceFile(path.join(folder, "index.html"), html)),
      Effect.mapError(notWritten(page)),
    );
  if (asked.png && pictures.length) yield* savePictures(page, folder, pictures);

  const saved = (asked.png ? pictures : []).map(({ name, width, height }) => ({
    name,
    file: path.join(asked.out, name),
    width,
    height,
  }));
  const summary = summarize(prepared);
  const outcome = outcomeOf(summary.valid, asked.png, pictures.length);
  const files = [page, ...saved.map(({ file }) => file)].join("\n");
  const report = [describe(name, summary), outcome.pngMessage, files].filter(Boolean).join("\n\n");
  yield* output.result(
    { file: name, ...outcome, ...summary, page, pictures: saved },
    report,
    outcome.passed ? 0 : 1,
  );
});
