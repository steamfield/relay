/** Arguments for checking Markdown files. */

import { Argument, Command, Flag } from "effect/cli";
import { checkMany } from "../core/check-many";
import { width } from "./inputs";

const paths = Argument.String("paths").pipe(
  Argument.withDescription("Files, folders or quoted patterns. Use - for stdin."),
  Argument.atLeast(1),
);

const strict = Flag.Boolean("strict").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Exit 1 on warnings as well as errors"),
);

/** Checks one or more paths. */
export const checkCommand = Command.make("check", { paths, width, strict }, checkMany).pipe(
  Command.withDescription("Check diagrams in Markdown files and list what to fix."),
);
