/** Looks at files and replaces them. */

import { Effect, FileSystem, Path, type PlatformError } from "effect";

/** Returns what is at a path, a link included, or nothing. */
export const infoOf = Effect.fnUntraced(function* (path: string) {
  const fs = yield* FileSystem.FileSystem;
  return yield* fs
    .lstat(path)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(undefined)));
});

/**
 * Moves a finished copy into place, so nobody ever reads half of it and a failed write leaves the old
 * file as it was. Keeps the old file's permissions. A link with that name is replaced, not followed.
 *
 * @param stillWanted - Asked just before the move. Returning false leaves the old file and gives false.
 */
export const replaceFile = Effect.fnUntraced(function* (
  target: string,
  content: string | Uint8Array,
  stillWanted: Effect.Effect<boolean, PlatformError.PlatformError> = Effect.succeed(true),
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const old = yield* infoOf(target);
  const folder = yield* fs.makeTempDirectoryScoped({
    directory: path.dirname(target),
    prefix: ".relay-",
  });
  const copy = path.join(folder, "copy");
  yield* fs.writeFile(copy, Buffer.from(content));
  if (old?.type === "File") yield* fs.chmod(copy, old.mode & 0o7777);
  if (!(yield* stillWanted)) return false;
  yield* fs.rename(copy, target);
  return true;
}, Effect.scoped);
