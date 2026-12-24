/** Colors Relay's own lines in a listing. To a Mermaid highlighter they are comments. */
import type { ShikiConfig } from "@astrojs/markdown-remark";
import { splitCommand } from "../diagrams/source.ts";

type Transformer = NonNullable<ShikiConfig["transformers"]>[number];

const COMMAND_COLOR = "var(--docs-code-command)";
const TEXT_COLOR = "var(--astro-code-foreground)";

/** The languages of the listings above a drawing. */
const LISTINGS = ["mermaid", "markdown"];

/**
 * Gives each `%%@command` the page's action color, and the rest of a diagram the color of ordinary code,
 * as the landing page does. Relay's lines are what a reader is here to learn.
 */
export const relayCommands: Transformer = {
  name: "relay-commands",
  tokens(lines) {
    if (!LISTINGS.includes(this.options.lang)) return;
    return lines.map((tokens) => {
      const [first] = tokens;
      if (!first) return tokens;
      const { offset } = first;
      const content = tokens.map((token) => token.content).join("");
      const line = splitCommand(content);
      if (!line) return [{ content, offset, color: TEXT_COLOR }];
      return [
        { content: line.command, offset, color: COMMAND_COLOR },
        { content: line.rest, offset: offset + line.command.length, color: TEXT_COLOR },
      ];
    });
  },
};
