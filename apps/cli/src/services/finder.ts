/** Resolves check arguments before any document is read. */

import { Context, Effect, FileSystem, Layer, Path, Result } from "effect";
import { InputError } from "../errors";
import { Host } from "./host";
import { notRead } from "./source";

const markdown = /\.(md|markdown)$/i;
const skipped = (name: string) => name.startsWith(".") || name === "node_modules";

function noMatches(argument: string) {
  return new InputError({
    message: `No Markdown files found for "${argument}".`,
    repair: "Name a Markdown file or check the folder or pattern.",
  });
}

/** A link to nothing counts as a file, so reading it says what's wrong without ending the run. */
const leadsToFile = Effect.fnUntraced(function* (link: string) {
  const fs = yield* FileSystem.FileSystem;
  const target = yield* fs.stat(link).pipe(
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(undefined)),
    Effect.mapError(notRead(link)),
  );
  return target === undefined || target.type === "File";
});

/** Walks real folders only, so a link back to a parent cannot start another walk. */
const inFolder = Effect.fnUntraced(function* (folder: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { cwd } = yield* Host;
  const pending = [folder];
  const files: string[] = [];
  while (pending.length) {
    const parent = pending.pop();
    if (!parent) break;
    const display = path.relative(cwd, parent).split(path.sep).join("/") || ".";
    const entries = yield* fs.readDirectoryEntries(parent).pipe(Effect.mapError(notRead(display)));
    for (const { name, type } of entries) {
      if (skipped(name)) continue;
      const child = path.join(parent, name);
      if (type === "Directory") pending.push(child);
      else if (markdown.test(name) && (type === "File" || (yield* leadsToFile(child))))
        files.push(child);
    }
  }
  return files;
});

/** Some patterns name a parent explicitly, so glob can reach a file through a folder link. */
const visibleParent = Effect.fnUntraced(function* (parent: string) {
  const { cwd } = yield* Host;
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  let current = cwd;
  for (const name of path.relative(cwd, parent).split(path.sep)) {
    if (!name) continue;
    if (name !== ".." && skipped(name)) return false;
    current = path.join(current, name);
    const info = yield* fs
      .lstat(current)
      .pipe(Effect.mapError(notRead(path.relative(cwd, current))));
    if (info.type === "SymbolicLink") return false;
  }
  return true;
});

/** Collects Markdown candidates from the host without reading their contents. */
function expand(pattern: string, cwd: string, glob: Host["Service"]["glob"]) {
  return Effect.tryPromise({
    try: async () => {
      const entries = [];
      for await (const entry of glob(pattern, {
        cwd,
        withFileTypes: true,
        exclude: (entry) => skipped(entry.name),
      })) {
        if (markdown.test(entry.name) && !skipped(entry.name)) entries.push(entry);
      }
      return entries;
    },
    catch: (cause) =>
      new InputError({
        message: `Relay could not expand ${pattern}.`,
        repair: "Check the pattern.",
        cause,
      }),
  });
}

/** Node treats unmatched delimiters as literal text. Existing literal names are resolved first. */
const matchFiles = Effect.fnUntraced(function* (pattern: string) {
  const { glob, cwd } = yield* Host;
  const path = yield* Path.Path;
  if (/\[[^\]]*$|\{[^}]*$/.test(pattern))
    return yield* new InputError({
      message: `Invalid pattern ${pattern}.`,
      repair: "Close each bracket or brace.",
    });
  const entries = yield* expand(pattern, cwd, glob);
  const files: string[] = [];
  const parents = new Map<string, boolean>();
  for (const entry of entries) {
    const parent = path.resolve(cwd, entry.parentPath);
    if (!parents.has(parent)) parents.set(parent, yield* visibleParent(parent));
    if (!parents.get(parent)) continue;
    const file = path.join(parent, entry.name);
    if (entry.isFile() || (entry.isSymbolicLink() && (yield* leadsToFile(file)))) files.push(file);
  }
  return files;
});

const inspect = Effect.fnUntraced(function* (argument: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { cwd } = yield* Host;
  const target = path.resolve(cwd, argument);
  const info = yield* Effect.result(fs.stat(target));
  if (Result.isFailure(info)) {
    if (info.failure.reason._tag === "NotFound" && /[*?[{]/.test(argument))
      return { kind: "pattern", target } as const;
    return yield* notRead(argument)(info.failure);
  }
  if (info.success.type === "File") return { kind: "file", target } as const;
  if (info.success.type === "Directory") return { kind: "folder", target } as const;
  return yield* new InputError({
    message: `${argument} is not a file or a folder.`,
    repair: "Name a file or folder directly.",
  });
});

const find = Effect.fnUntraced(function* (paths: readonly string[]) {
  const path = yield* Path.Path;
  const { cwd } = yield* Host;
  const files = new Set<string>();
  for (const argument of paths) {
    if (argument === "-")
      return yield* new InputError({
        message: "Stdin cannot be combined with other paths.",
        repair: "Use relay check - on its own.",
      });
    const { kind, target } = yield* inspect(argument);
    let matches = [target];
    if (kind === "folder") matches = yield* inFolder(target);
    if (kind === "pattern") matches = yield* matchFiles(argument);
    if (!matches.length) return yield* noMatches(argument);
    for (const file of matches) {
      const name = path.relative(cwd, file).split(path.sep).join("/");
      files.add(name === "-" ? "./-" : name);
    }
  }
  return [...files].sort();
});

/** Finds unique Markdown paths relative to the working folder. */
export class Finder extends Context.Service<
  Finder,
  {
    find: (paths: readonly string[]) => Effect.Effect<string[], InputError>;
    isFile: (path: string) => Effect.Effect<boolean, InputError>;
  }
>()("relay/Finder") {
  static layer = Layer.effect(
    Finder,
    Effect.gen(function* () {
      const context = yield* Effect.context<FileSystem.FileSystem | Path.Path | Host>();
      return Finder.of({
        find: (paths) => find(paths).pipe(Effect.provide(context)),
        isFile: (path) =>
          inspect(path).pipe(
            Effect.map(({ kind }) => kind === "file"),
            Effect.provide(context),
          ),
      });
    }),
  );
}
