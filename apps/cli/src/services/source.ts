/** Reads the Markdown a command was given, and writes a file back without losing what's in it. */

import { Context, Effect, FileSystem, Layer, Path, type PlatformError } from "effect";
import { InputError } from "../errors";
import { Host } from "./host";

const unreadable: Record<string, string> = {
  NotFound: "There is no file at",
  PermissionDenied: "You have no permission to read",
};

const notRead =
  (path: string) =>
  ({ reason }: PlatformError.PlatformError) =>
    new InputError({
      message: `${unreadable[reason._tag] ?? "Relay could not read"} ${path}.`,
      repair: "Check the path.",
    });

/** Turns a failed write into an error that names the file or folder. */
export const notWritten =
  (path: string) =>
  ({ reason }: PlatformError.PlatformError) =>
    new InputError({
      message:
        reason._tag === "PermissionDenied"
          ? `You have no permission to write ${path}.`
          : `Relay could not write ${path}.`,
      repair: "Check the path and who may write there.",
    });

/** The most the library reads. Checked before a file is loaded, so a huge one costs nothing. */
export const sizeLimit = 2 * 1024 * 1024;

/** What the library says about a document of this size. */
const tooLarge = () =>
  new InputError({
    message: "Document exceeds 2 MiB.",
    repair: "Divide the document into smaller articles.",
    diagnostic: "E_LIMIT",
  });

/** A byte order mark stays in the text, so writing it back changes nothing the author didn't ask for. */
const text = (bytes: Uint8Array) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

const decode = (name: string, bytes: Uint8Array) =>
  Effect.try({
    try: () => text(bytes),
    catch: () =>
      new InputError({ message: `${name} is not UTF-8 text.`, repair: "Save it as UTF-8." }),
  });

export class Source extends Context.Service<
  Source,
  {
    /** Reads a file, or stdin when the path is `-`. */
    read: (path: string) => Effect.Effect<{ name: string; markdown: string }, InputError>;
    /** Writes a file that still holds `before`. Fails and changes nothing when it doesn't. */
    replace: (path: string, before: string, after: string) => Effect.Effect<void, InputError>;
  }
>()("relay/Source") {
  static layer = Layer.effect(
    Source,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const host = yield* Host;

      const readFile = Effect.fnUntraced(function* (path: string) {
        const target = paths.resolve(host.cwd, path);
        const info = yield* fs.stat(target).pipe(Effect.mapError(notRead(path)));
        if (info.type === "Directory")
          return yield* new InputError({
            message: `Expected a Markdown file, and found a folder at ${path}.`,
            repair: "Name a file inside it.",
          });
        if (info.size > sizeLimit) return yield* tooLarge();
        const bytes = yield* fs.readFile(target).pipe(Effect.mapError(notRead(path)));
        return yield* decode(path, bytes);
      });

      /** Moves a finished copy over the file, so nobody ever reads half of it. */
      const swap = Effect.fnUntraced(function* (path: string, before: string, after: string) {
        // A link keeps pointing where it did, because its target is what changes.
        const target = yield* fs.realPath(paths.resolve(host.cwd, path));
        yield* fs.access(target, { writable: true });
        const { mode } = yield* fs.stat(target);
        const folder = yield* fs.makeTempDirectoryScoped({
          directory: paths.dirname(target),
          prefix: ".relay-",
        });
        const copy = paths.join(folder, "copy.md");
        yield* fs.writeFileString(copy, after);
        yield* fs.chmod(copy, mode & 0o7777);
        const now = Buffer.from(yield* fs.readFile(target));
        if (!now.equals(Buffer.from(before))) return false;
        yield* fs.rename(copy, target);
        return true;
      }, Effect.scoped);

      return {
        read: Effect.fnUntraced(function* (path) {
          if (path !== "-") return { name: path, markdown: yield* readFile(path) };
          const bytes = yield* Effect.tryPromise({
            try: host.readStdin,
            catch: () =>
              new InputError({
                message: "Relay could not read stdin.",
                repair: "Pipe a Markdown file into it, or name one.",
              }),
          });
          if (bytes.length > sizeLimit) return yield* tooLarge();
          return { name: "stdin", markdown: yield* decode("stdin", bytes) };
        }),
        replace: Effect.fnUntraced(function* (path, before, after) {
          const swapped = yield* swap(path, before, after).pipe(Effect.mapError(notWritten(path)));
          if (!swapped)
            return yield* new InputError({
              message: `${path} changed while Relay was working.`,
              repair: "Run it again.",
            });
        }),
      };
    }),
  );
}
