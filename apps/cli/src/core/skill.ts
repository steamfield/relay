/** `relay skill install`: writes the skill where coding agents look for one. */

import { Effect, FileSystem, Path, type PlatformError } from "effect";
import { AppConfig } from "../config";
import { InputError, SkillConflict } from "../errors";
import { skillText } from "../guide/skill";
import { Host } from "../services/host";
import { Output } from "../services/output";

const agentFolders = [".claude", ".agents"];

interface Target {
  /** The folders to make, outermost first. */
  folders: string[];
  file: string;
  found: "missing" | "same" | "different";
}

const linkOrOther = (path: string) =>
  new SkillConflict({
    message: `${path} is a link or isn’t a normal file or folder, and Relay won’t write through it.`,
    repair: "Move it aside, or save what relay skill install --print prints.",
  });

const infoOf = Effect.fnUntraced(function* (path: string) {
  const fs = yield* FileSystem.FileSystem;
  return yield* fs
    .lstat(path)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(undefined)));
});

/** Looks at one place for the skill without changing anything. */
const inspect = Effect.fnUntraced(function* (base: string, agent: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = [agent, "skills", "relay"].map((_, index, names) =>
    path.join(base, ...names.slice(0, index + 1)),
  );
  for (const folder of folders) {
    const info = yield* infoOf(folder);
    if (info && info.type !== "Directory") return yield* linkOrOther(folder);
  }
  const file = path.join(base, agent, "skills", "relay", "SKILL.md");
  const info = yield* infoOf(file);
  if (info && info.type !== "File") return yield* linkOrOther(file);
  if (!info) return { folders, file, found: "missing" } satisfies Target;
  const same = (yield* fs.readFileString(file)) === skillText;
  return { folders, file, found: same ? "same" : "different" } satisfies Target;
});

const notInstalled = (file: string) => (error: PlatformError.PlatformError) =>
  new InputError({
    message: `Relay could not install the skill at ${file} (${error.reason._tag}).`,
    repair: "Check who may write there, or save what relay skill install --print prints.",
  });

const baseFolder = Effect.fnUntraced(function* (project: boolean) {
  if (project) return (yield* Host).cwd;
  const { home } = yield* AppConfig;
  if (home) return home;
  return yield* new InputError({
    message: "HOME isn’t set, so Relay doesn’t know where your skills are.",
    repair: "Set HOME, or use --project or --print.",
  });
});

/** Puts a new file in place of any old one, so a link to the old one keeps its contents. */
const write = Effect.fnUntraced(function* ({ folders, file }: Target) {
  const fs = yield* FileSystem.FileSystem;
  for (const folder of folders) if (!(yield* infoOf(folder))) yield* fs.makeDirectory(folder);
  yield* fs.remove(file, { force: true });
  yield* fs.writeFileString(file, skillText, { flag: "wx" });
});

const install = Effect.fnUntraced(function* (base: string, force: boolean) {
  // Both places are checked before either is written, so a refusal leaves nothing half done.
  const targets: Target[] = [];
  for (const agent of agentFolders)
    targets.push(
      yield* inspect(base, agent).pipe(
        Effect.catchTag("PlatformError", (error) =>
          Effect.fail(notInstalled(`${base}/${agent}`)(error)),
        ),
      ),
    );
  const conflict = targets.find(({ found }) => found === "different");
  if (conflict && !force)
    return yield* new SkillConflict({
      message: `A different skill is at ${conflict.file}.`,
      repair: "Look at it first, then use --force to replace it.",
    });
  for (const target of targets)
    if (target.found !== "same")
      yield* write(target).pipe(Effect.mapError(notInstalled(target.file)));
  return targets.map(({ file, found }) => ({
    path: file,
    action: found === "same" ? "unchanged" : "written",
  }));
});

export const installSkill = Effect.fn("skill.install")(function* (options: {
  project: boolean;
  force: boolean;
  print: boolean;
}) {
  const output = yield* Output;
  if (options.print) return yield* output.document({ files: [], text: skillText }, skillText);
  const base = yield* baseFolder(options.project);
  const files = yield* install(base, options.force);
  const lines = files.map(
    ({ path, action }) => `${action === "written" ? "Installed" : "Unchanged"} ${path}`,
  );
  yield* output.result({ files }, lines.join("\n"));
});
