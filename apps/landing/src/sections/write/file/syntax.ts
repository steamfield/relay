/** How each line of the file is printed: Relay's command apart from the rest. */
import { splitCommand } from "../../../diagrams/source";

export type Token = { text: string; className: string };

const COMMAND = "text-relay-action font-semibold";
const MERMAID = "text-relay-ink";
const RELAY = "text-soft";
const MARKDOWN = "text-relay-muted";

/** The pieces of one line, in order. Joined together they are the line itself. */
export function tokensOf(line: string): Token[] {
  const split = splitCommand(line);
  if (split)
    return [
      { text: split.command, className: COMMAND },
      { text: split.rest, className: RELAY },
    ];
  return [{ text: line, className: /^(#|```|~~~)/.test(line) ? MARKDOWN : MERMAID }];
}

/** One printed line: its number in the margin, and a band behind it when it is marked. */
export const LINE =
  "relative min-h-[1lh] *:whitespace-pre-wrap pr-3 pl-11 [counter-increment:line] before:absolute before:left-0 before:w-7 before:text-right before:text-relay-muted before:content-[counter(line)] data-[mark=added]:bg-relay-action/10 data-[mark=error]:bg-relay-waiting/35";
