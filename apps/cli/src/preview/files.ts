/** Keeps the initial file list fixed and serializes saves and change checks per destination. */
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { Effect, FileSystem, type Path } from "effect";
import { markdown } from "../core/library";
import { InputError } from "../errors";
import { destination, readPinned, watchFolder } from "../platform/preview";
import { replaceFile } from "../services/files";
import { Finder } from "../services/finder";
import { Host } from "../services/host";
import { sizeLimit } from "../services/source";
import type { Change, Save } from "./protocol";

const revisionOf = (text: string) => createHash("sha256").update(text).digest("hex");
type Entry = {
  id: string;
  name: string;
  path: string;
  target: string;
  revision: string | undefined;
};
type Replace = (entry: Entry, text: string, base: string) => Promise<boolean>;

const unavailable = (name: string) => ({
  message: `Relay could not read ${name} at its original location.`,
  repair: "Check the path, permissions and UTF-8 encoding, or restore the file.",
});

const candidates = Effect.fnUntraced(function* (paths: readonly string[]) {
  const finder = yield* Finder;
  const { cwd } = yield* Host;
  const fs = yield* FileSystem.FileSystem;
  const names = new Map<string, boolean>();
  for (const path of paths) {
    if (path === "-")
      return yield* new InputError({
        message: "Preview cannot follow stdin.",
        repair: "Name a file on disk.",
      });
    const found = yield* finder.find([path]);
    const folder = yield* fs.stat(resolve(cwd, path)).pipe(
      Effect.map((info) => info.type === "Directory"),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(false)),
      Effect.mapError((cause) => new InputError({ ...unavailable(path), cause })),
    );
    for (const name of found) names.set(name, folder && (names.get(name) ?? true));
    if (names.size > 200)
      return yield* new InputError({
        message: "More than 200 files matched.",
        repair: "Choose fewer files.",
      });
  }
  return names;
});

const selection = Effect.fnUntraced(function* (paths: readonly string[]) {
  const names = yield* candidates(paths);
  const { cwd } = yield* Host;
  const entries: Entry[] = [];
  for (const name of [...names.keys()].sort()) {
    const path = resolve(cwd, name);
    const { target, text } = yield* Effect.tryPromise({
      try: async () => {
        const target = await destination(path);
        return { target, text: await readPinned(path, target) };
      },
      catch: (cause) =>
        new InputError({
          message: `Relay could not read ${name}.`,
          repair: "Choose a regular UTF-8 file up to 2 MiB.",
          cause,
        }),
    });
    if (names.get(name)) {
      const { compileDocument } = yield* markdown;
      const doc = compileDocument(text, { mode: "warn" });
      if (!doc.ok || !doc.value.blocks.some((block) => block.disposition !== "preserve")) continue;
    }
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

async function read(entry: Entry) {
  const markdown = await readPinned(entry.path, entry.target);
  return { markdown, revision: revisionOf(markdown) };
}

function encode(before: string, markdown: string) {
  const bom = before.startsWith("\uFEFF") ? "\uFEFF" : "";
  const newline = before.includes("\r\n") ? "\r\n" : "\n";
  return bom + markdown.replace(/^\uFEFF/, "").replace(/\r?\n/g, newline);
}

async function save(entries: Entry[], entry: Entry, body: Save, replace: Replace) {
  const current = await read(entry);
  if (body.base !== current.revision) return current;
  const text = encode(current.markdown, body.markdown);
  if (Buffer.byteLength(text) > sizeLimit) throw new RangeError("Document exceeds 2 MiB.");
  if (!(await replace(entry, text, body.base))) return read(entry);
  const revision = revisionOf(text);
  for (const other of entries) if (other.target === entry.target) other.revision = revision;
  return { revision };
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
    save: (entry: Entry, body: Save) => serial(entry, () => save(entries, entry, body, replace)),
    watch: (send: (change: Change) => void, fail: (error: Error) => void) =>
      follow(entries, (entry) => serial(entry, () => read(entry)), send, fail),
    idle: () => Promise.all(pending.values()),
  };
}

function observe(
  check: (entry: Entry) => ReturnType<typeof read>,
  send: (change: Change) => void,
  schedule: (entry: Entry, delay: number) => void,
) {
  const missing = new Map<Entry, number>();
  return async function inspect(entry: Entry) {
    try {
      const { revision } = await check(entry);
      missing.delete(entry);
      if (entry.revision !== revision) send({ id: entry.id, revision });
      entry.revision = revision;
    } catch {
      const deadline = missing.get(entry) ?? performance.now() + 500;
      const remaining = deadline - performance.now();
      if (remaining > 0) {
        missing.set(entry, deadline);
        schedule(entry, Math.ceil(remaining));
      } else if (entry.revision !== undefined) {
        entry.revision = undefined;
        send({ id: entry.id, unavailable: unavailable(entry.name) });
      }
    }
  };
}

function follow(
  entries: Entry[],
  check: (entry: Entry) => ReturnType<typeof read>,
  send: (change: Change) => void,
  fail: (error: Error) => void,
) {
  const timers = new Map<Entry, NodeJS.Timeout>();
  const inspect = observe(check, send, schedule);
  const watchers = new Map<string, ReturnType<typeof watchFolder>>();
  let stopped = false;
  function schedule(entry: Entry, delay: number) {
    if (stopped) return;
    clearTimeout(timers.get(entry));
    timers.set(
      entry,
      setTimeout(() => void inspect(entry), delay),
    );
  }
  function stop() {
    stopped = true;
    for (const watcher of watchers.values()) watcher.close();
    for (const timer of timers.values()) clearTimeout(timer);
  }
  try {
    for (const entry of entries) {
      for (const folder of [dirname(entry.target), dirname(entry.path)]) {
        if (watchers.has(folder)) continue;
        const watcher = watchFolder(folder, (_event, name) => {
          for (const item of entries)
            if (!name || [item.target, item.path].includes(resolve(folder, name)))
              schedule(item, 40);
        });
        watchers.set(folder, watcher);
        watcher.on("error", fail);
      }
      schedule(entry, 40);
    }
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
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
