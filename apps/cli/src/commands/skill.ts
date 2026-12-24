import { Command, Flag } from "effect/cli";
import { installSkill } from "../core/skill";

const project = Flag.Boolean("project").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Install it for this folder instead of for you"),
);
const force = Flag.Boolean("force").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Replace a skill that’s different"),
);
const print = Flag.Boolean("print").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Print the skill and write nothing"),
);

const install = Command.make("install", { project, force, print }, installSkill).pipe(
  Command.withDescription(
    "Install the skill for Claude Code (.claude/skills) and for Codex and others (.agents/skills).",
  ),
);

export const skillCommand = Command.make("skill").pipe(
  Command.withDescription("Teach your coding agent to use this command."),
  Command.withSubcommands([install]),
);
