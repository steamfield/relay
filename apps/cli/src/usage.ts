/** How each command is written, for error messages. */

import { themeNames } from "./core/themes";

const theme = `[--theme ${themeNames.join("|")}]`;

const start = "[--view <path|line N>] [--step <id>]";

const commands: Record<string, string> = {
  check: "<file|folder|pattern>... [--width <px>] [--strict] [--json]",
  guide: "[topic] [--json]",
  preview: `<file|folder|pattern>... [--port <n>] [--no-open] ${theme} [--json]`,
  sheet: `<file> --out <folder> [--png] [--width <px>] [--phone] [--mode light|dark] ${theme} [--json]`,
  rename: "<file> <path.to.part> <new-id> [--line <n>] [--json]",
  extract: '<file> <view> --parts a,b --id x [--label "X"] [--line <n>] [--json]',
  add: "<file> <path.to.part> --type <type> [--neighbors a,b|none] [--line <n>] [--json]",
  link: `<file> ${start} [--json]`,
  open: `<file> ${start} [--json]`,
  "skill install": "[--project] [--force] [--print] [--json]",
  mcp: "",
};

/** Returns the usage line of a command, given its path from the root. */
export function usageOf([, ...path]: readonly string[]): string {
  const name = path[0] === "skill" ? "skill install" : path[0];
  const rest = name === undefined ? undefined : commands[name];
  if (rest === undefined) return "Run relay --help to see the commands.";
  return `Usage: relay ${name} ${rest}`.trimEnd();
}
