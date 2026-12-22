/** Splits a line of the file into Relay's command and the rest, and says how each is printed. */
export type Token = { text: string; className: string };

const COMMAND = "text-action font-semibold";
const MERMAID = "text-ink";
const RELAY = "text-soft";
const MARKDOWN = "text-muted";

/** The pieces of one line, in order. Joined together they are the line itself. */
export function tokensOf(line: string): Token[] {
  const [, command, rest] = /^(\s*%%@\w+)(.*)$/.exec(line) ?? [];
  if (command !== undefined)
    return [
      { text: command, className: COMMAND },
      { text: rest ?? "", className: RELAY },
    ];
  return [{ text: line, className: /^(#|```|~~~)/.test(line) ? MARKDOWN : MERMAID }];
}

/** One printed line: its number in the margin, and a band behind it when it is marked. */
export const LINE =
  "relative min-h-[1lh] *:whitespace-pre-wrap pr-3 pl-11 [counter-increment:line] before:absolute before:left-0 before:w-7 before:text-right before:text-muted before:content-[counter(line)] data-[mark=added]:bg-action/10 data-[mark=error]:bg-waiting/35";
