/** Keeps the initial file list fixed and serializes saves and change checks per destination. */
import { Effect, FileSystem, type Path } from "effect";
import { readPinned } from "../platform/preview";
import { replaceFile } from "../services/files";
import { sizeLimit } from "../services/source";
import { encode } from "./endings";
import { follow } from "./follow";
import type { Change, Save } from "./protocol";
import { type Entry, revisionOf, selection } from "./selection";

type Replace = (entry: Entry, text: string, base: string) => Promise<boolean>;

async function read(entry: Entry) {
  const markdown = await readPinned(entry.path, entry.target);
  return { markdown, revision: revisionOf(markdown) };
}

async function save(entry: Entry, body: Save, replace: Replace) {
  const current = await read(entry);
  if (body.base !== current.revision) return current;
  const text = encode(current.markdown, body.markdown);
  if (text === current.markdown) return { revision: current.revision };
  if (Buffer.byteLength(text) > sizeLimit) throw new RangeError("Document exceeds 2 MiB.");
  if (!(await replace(entry, text, body.base))) return read(entry);
  // The watcher reports this revision, so that every other open page follows it.
  return { revision: revisionOf(text) };
}

function fileList(entries: Entry[], replace: Replace) {
  const pending = new Map<string, Promise<void>>();
  function serial<T>(entry: Entry, task: () => Promise<T>) {
    const work = (pending.get(entry.target) ?? Promise.resolve()).then(task);
    pending.set(
      entry.target,
      work.then(
        () => {},
        () => {},
      ),
    );
    return work;
  }
  return {
    list: entries.map(({ id, name }) => ({ id, name })),
    find: (id: string) => entries.find((entry) => entry.id === id),
    read,
    save: (entry: Entry, body: Save) => serial(entry, () => save(entry, body, replace)),
    watch: (send: (change: Change) => void, fail: (error: Error) => void) =>
      follow(entries, (entry) => serial(entry, () => read(entry)), send, fail),
    idle: () => Promise.all(pending.values()),
  };
}

/** Opens the selected files and supplies the HTTP adapter with a guarded atomic replacement. */
export const previewFiles = Effect.fnUntraced(function* (paths: readonly string[]) {
  const entries = yield* selection(paths);
  const fs = yield* FileSystem.FileSystem;
  const run = Effect.runPromiseWith(yield* Effect.context<FileSystem.FileSystem | Path.Path>());
  return fileList(entries, (entry, text, base) =>
    run(
      Effect.gen(function* () {
        yield* fs.access(entry.target, { writable: true });
        const unchanged = Effect.tryPromise(() => read(entry)).pipe(
          Effect.map((now) => now.revision === base),
          Effect.catch(() => Effect.succeed(false)),
        );
        return yield* replaceFile(entry.target, text, unchanged);
      }),
    ),
  );
});

/** Operations available for this invocation. */
export type PreviewFiles = Effect.Success<ReturnType<typeof previewFiles>>;
