/** The command tree. */

import { Effect } from "effect";
import { CliError, Command, Flag } from "effect/cli";
import { checkCommand } from "./commands/check";
import { addCommand, extractCommand } from "./commands/edits";
import { guideCommand } from "./commands/guide";
import { linkCommand } from "./commands/link";
import { mcpCommand } from "./commands/mcp";
import { openCommand } from "./commands/open";
import { previewCommand } from "./commands/preview";
import { renameCommand } from "./commands/rename";
import { sheetCommand } from "./commands/sheet";
import { skillCommand } from "./commands/skill";
import { Output } from "./services/output";

const json = Flag.Boolean("json").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Print one JSON object"),
);

export const cli = Command.make("relay").pipe(
  Command.withDescription("Check, see and fix the Relay diagrams in a Markdown file."),
  Command.withSharedFlags({ json }),
  Command.withHandler(() =>
    Effect.fail(new CliError.ShowHelp({ commandPath: ["relay"], errors: [] })),
  ),
  Command.withSubcommands([
    checkCommand,
    guideCommand,
    sheetCommand,
    renameCommand,
    extractCommand,
    addCommand,
    linkCommand,
    openCommand,
    previewCommand,
    skillCommand,
    mcpCommand,
  ]),
  Command.provideEffectDiscard(({ json }) =>
    Effect.flatMap(Output, (output) => output.setJson(json)),
  ),
);
