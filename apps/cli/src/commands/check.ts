import { Command, Flag } from "effect/cli";
import { check } from "../core/check";
import { file, width } from "./inputs";

const strict = Flag.Boolean("strict").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Exit 1 on warnings as well as errors"),
);

export const checkCommand = Command.make("check", { file, width, strict }, check).pipe(
  Command.withDescription("List every diagram in a file with its size, and what to fix."),
);
