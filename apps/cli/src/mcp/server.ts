/** The MCP server's four tools. Plain promises, and nothing here touches the computer it runs on. */

import { McpServer } from "@modelcontextprotocol/server";
import { checkMarkdown, describe } from "@steamfield/relay/author";
import { parse } from "@steamfield/relay/source";
import { z } from "zod";
import { themeNames, themesInWords } from "../core/themes";
import { type Topic, topicNames } from "../guide/topics";
import { draw, type Painter } from "./draw";
import { rename } from "./rename";
import { accepted, type CallRecord, Refused, runTool } from "./run";

/** Services supplied for one MCP connection. */
export interface Deps extends Painter {
  version: string;
  guide: (topic: Topic) => Promise<string>;
  log: (record: CallRecord) => void;
}

const instructions =
  "Relay draws system diagrams from Markdown with mermaid fences. Call read_guide before writing the first one. " +
  "Then call draw_diagram with the whole document, look at the picture, fix what the findings say and draw it again. " +
  "Give the person the picture, the link and the Markdown.";

const markdown = z.string().describe("The whole Markdown document, with its mermaid fences.");
const width = z
  .int()
  .min(480)
  .max(1088)
  .default(1088)
  .describe("The width in pixels of the column the diagram will be read in");
/** Nothing is stored or changed, so asking twice is safe. */
const annotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

/** @throws {Refused} When the caller gave one diagram without its Markdown fence. */
function requireFence(source: string) {
  if (/^ {0,3}(`{3,}|~{3,})/m.test(source) || !parse(source).ok) return;
  const end = source.endsWith("\n") ? "" : "\n";
  throw new Refused(
    `Put the diagram in a mermaid fence. Use this Markdown:\n\n\`\`\`mermaid\n${source}${end}\`\`\``,
  );
}

/** Returns a server for one connection. */
export function createServer({ version, guide, log, ...painter }: Deps): McpServer {
  const server = new McpServer({ name: "@steamfield/relay", version }, { instructions });
  server.registerTool(
    "read_guide",
    {
      title: "Read how to write a diagram",
      description:
        "Read how to write a Relay diagram. Call it once before writing the first one. For more than about ten parts, read systems too.",
      inputSchema: z.strictObject({ topic: z.enum(topicNames).default("author") }),
      annotations,
    },
    ({ topic }) => runTool(log, "read_guide", async () => ({ text: await guide(topic) })),
  );
  server.registerTool(
    "check_diagram",
    {
      title: "Check a diagram",
      description:
        "List every diagram in a Markdown document with its size, what's wrong and how to fix it, without a picture. Faster than draw_diagram.",
      inputSchema: z.strictObject({ markdown, width }),
      annotations,
    },
    (asked) =>
      runTool(log, "check_diagram", async () => {
        requireFence(asked.markdown);
        const summary = accepted(
          await checkMarkdown(asked.markdown, asked.width, { plain: "warn" }),
        );
        return { text: describe("document", summary), structured: summary };
      }),
  );
  server.registerTool(
    "draw_diagram",
    {
      title: "Draw a diagram",
      description:
        "Draw one diagram of a Markdown document as a picture, in light or dark mode, with findings and a link to that view and step in Playground. Choose a view by path or line N.",
      inputSchema: z.strictObject({
        markdown,
        view: z
          .string()
          .optional()
          .describe(
            "The path of the diagram to draw, such as shop.orders, or line N. The first one by default",
          ),
        step: z
          .string()
          .optional()
          .describe("The ID of a step to show as it looks once it's finished"),
        width,
        layout: z.enum(["wide", "phone"]).default("wide"),
        theme: z.enum(themeNames).default("switchboard").describe(themesInWords),
        mode: z.enum(["light", "dark"]).default("light"),
      }),
      annotations,
    },
    (asked, { mcpReq }) =>
      runTool(log, "draw_diagram", () => {
        requireFence(asked.markdown);
        return draw(asked, painter, mcpReq.signal);
      }),
  );
  server.registerTool(
    "rename_part",
    {
      title: "Rename a part",
      description:
        "Change a part's ID everywhere a Markdown document uses it: links, commands and the diagrams inside it. Returns the edited document.",
      inputSchema: z.strictObject({
        markdown,
        part: z
          .string()
          .describe("The part: its diagram's path, a dot and its ID, such as shop.orders"),
        new_id: z.string().describe("The ID to give it"),
        line: z
          .int()
          .positive()
          .optional()
          .describe("The line the diagram starts on, when two have the same path"),
      }),
      annotations,
    },
    (asked) => runTool(log, "rename_part", () => rename(asked)),
  );
  return server;
}
