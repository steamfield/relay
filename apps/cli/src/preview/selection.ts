/** Resolves preview arguments once, keeping explicit names even without a diagram. */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { Effect, Result } from "effect";
import { markdown } from "../core/library";
import { InputError } from "../errors";
import { destination, readPinned } from "../platform/preview";
import { Finder } from "../services/finder";
import { Host } from "../services/host";
import { Output } from "../services/output";

/** Hashes losslessly decoded UTF-8, including the byte order mark. */
export const revisionOf = (text: string) => createHash("sha256").update(text).digest("hex");
/** A name and the destination it had at startup. */
export type Entry = {
  id: string;
  name: string;
  path: string;
  target: string;
  revision: string | undefined;
};
const candidates = Effect.fnUntraced(function* (paths: readonly string[]) {
  const finder = yield* Finder;

  const names = new Map<string, boolean>();
  for (const path of paths) {
    if (path === "-")
      return yield* new InputError({
        message: "Preview cannot follow stdin.",
        repair: "Name a file on disk.",
      });
    const found = yield* finder.find([path]);
    const explicit = yield* finder.isFile(path);
    for (const name of found) names.set(name, explicit || names.get(name) === true);
  }
  return names;
});

const load = Effect.fnUntraced(function* (path: string, name: string) {
  return yield* Effect.tryPromise({
    try: async () => {
      const target = await destination(path);
      return { target, text: await readPinned(path, target) };
    },
    catch: (cause) =>
      new InputError({
        message: `Relay could not read ${name}.`,
        repair:
          cause instanceof Error && cause.name === "TypeError"
            ? "Save it as UTF-8."
            : "Choose a regular UTF-8 file up to 2 MiB.",
        cause,
      }),
  });
});

function reason(cause: unknown) {
  if (cause instanceof TypeError) return "Expected UTF-8 text.";
  if (cause instanceof Error && !("code" in cause)) return cause.message;
  return "Check the path and read permissions.";
}

/** Reads candidates in order and counts only the files the page can open. */
export const selection = Effect.fnUntraced(function* (paths: readonly string[]) {
  const names = yield* candidates(paths);
  const { cwd } = yield* Host;
  const output = yield* Output;
  const entries: Entry[] = [];
  for (const name of [...names.keys()].sort()) {
    const path = resolve(cwd, name);
    const loaded = yield* Effect.result(load(path, name));
    if (Result.isFailure(loaded)) {
      if (names.get(name)) return yield* loaded.failure;
      yield* output.note(`Skipped ${name}. ${reason(loaded.failure.cause)}`);
      yield* output.flush;
      continue;
    }
    const { target, text } = loaded.success;
    if (!names.get(name)) {
      const { compileDocument } = yield* markdown;
      const doc = compileDocument(text, { mode: "warn" });
      if (!doc.ok || !doc.value.blocks.some((block) => block.disposition !== "preserve")) continue;
    }
    if (entries.length === 200)
      return yield* new InputError({
        message: "More than 200 files matched.",
        repair: "Choose fewer files.",
      });
    entries.push({
      id: String(entries.length + 1),
      name,
      path,
      target,
      revision: revisionOf(text),
    });
  }
  if (!entries.length)
    return yield* new InputError({
      message: "No diagrams found.",
      repair: "Choose a folder with Mermaid diagrams.",
    });
  return entries;
});
