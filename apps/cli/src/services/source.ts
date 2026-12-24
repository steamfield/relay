/** Reads the Markdown a command was given, and writes a file back without losing what's in it. */

import { Context, Effect, FileSystem, Layer, Path } from "effect";
import { InputError } from "../errors";
import { Host } from "./host";

const reasons: Record<string, string> = {
  NotFound: "There is no file at",
  PermissionDenied: "You have no permission to read",
};

/** A byte order mark stays in the text, so writing it back changes nothing the author didn't ask for. */
const decode = (name: string, bytes: Uint8Array) =>
  Effect.try({
    try: () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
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
        const info = yield* fs.stat(target);
        if (info.type === "Directory")
          return yield* new InputError({
            message: `Expected a Markdown file, and found a folder at ${path}.`,
            repair: "Name a file inside it.",
          });
        return yield* fs.readFile(target);
      });

      return {
        read: Effect.fnUntraced(function* (path) {
          if (path === "-") {
            const bytes = yield* Effect.promise(host.readStdin);
            return { name: "stdin", markdown: yield* decode("stdin", bytes) };
          }
          const bytes = yield* readFile(path).pipe(
            Effect.catchTag("PlatformError", ({ reason }) =>
              Effect.fail(
                new InputError({
                  message: `${reasons[reason._tag] ?? "Relay could not read"} ${path}.`,
                  repair: "Check the path.",
                }),
              ),
            ),
          );
          return { name: path, markdown: yield* decode(path, bytes) };
        }),
        replace: () => Effect.die(new Error("Not implemented.")),
      };
    }),
  );
}
