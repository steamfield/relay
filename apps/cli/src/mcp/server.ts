/** The MCP server's tools. Plain promises, and nothing here touches the computer it runs on. */

import { McpServer } from "@modelcontextprotocol/server";
import { checkMarkdown, describe } from "@steamfield/relay/author";
import { compileDocument } from "@steamfield/relay/markdown";
import { parse } from "@steamfield/relay/source";
import { z } from "zod";
import { editDocument, insideTypes, type Request } from "../core/edits";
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

const line = z
  .int()
  .positive()
  .optional()
  .describe("The line the diagram starts on, when two have the same path");

/** @throws {Refused} When the document or requested edit cannot be read. */
async function edit(asked: Request & { markdown: string }) {
  requireFence(asked.markdown);
  const document = accepted(compileDocument(asked.markdown, { mode: "warn" }));
  const change = await editDocument(document, "The document", asked);
  if ("ambiguous" in change)
    throw new Refused(`${change.ambiguous} Pass the line of the one you mean.`);
  const { markdown, report } = accepted(change);
  return { text: markdown, report };
}

function registerEdits(server: McpServer, log: Deps["log"]) {
  server.registerTool(
    "extract_parts",
    {
      title: "Move parts into a new diagram",
      description:
        "When one drawing holds more than a reader can follow, move parts of a flowchart into their own diagram. Returns the edited document and the links that changed.",
      inputSchema: z.strictObject({
        markdown,
        view: z.string().describe("The path of the flowchart, such as shop.orders"),
        parts: z.array(z.string()).min(1).describe("IDs of parts or groups to move"),
        id: z.string().describe("The ID of the new part"),
        label: z.string().optional().describe("The name to show on the new part"),
        line,
      }),
      annotations,
    },
    (asked) => runTool(log, "extract_parts", () => edit(asked)),
  );
  server.registerTool(
    "add_diagram_inside",
    {
      title: "Add a diagram inside a part",
      description:
        "Explain what one part does with a diagram inside it. Returns the edited document and the words to replace.",
      inputSchema: z.strictObject({
        markdown,
        part: z.string().describe("The path of the part, such as shop.orders"),
        type: z.enum(insideTypes),
        neighbors: z
          .array(z.string())
          .optional()
          .describe("Linked IDs to include. Pass [] for none"),
        line,
      }),
      annotations,
    },
    (asked) => runTool(log, "add_diagram_inside", () => edit(asked)),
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
  registerEdits(server, log);
  return server;
}
