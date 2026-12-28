/** The tools as an MCP client sees them, with a stand-in for Chrome. */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { decodeLink } from "@steamfield/relay/link";
import { expect, onTestFinished, test } from "vitest";
import type { CallRecord } from "../src/mcp/run";
import { createServer, type Deps } from "../src/mcp/server";
import type { Shot } from "../src/platform/chrome";

async function connect(
  { playgroundUrl }: Pick<Deps, "playgroundUrl"> = { playgroundUrl: "https://relay.test/" },
) {
  const records: CallRecord[] = [];
  const shots: Shot[] = [];
  const server = createServer({
    version: "0.0.0",
    playgroundUrl,
    guide: async (topic) => `Guide to ${topic}`,
    paint: async (shot) => {
      shots.push(shot);
      return Uint8Array.of(137, 80, 78, 71);
    },
    log: (record) => records.push(record),
  });
  const client = new Client({ name: "relay-test", version: "0.0.0" });
  const [app, tools] = InMemoryTransport.createLinkedPair();
  onTestFinished(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(tools);
  await client.connect(app);
  async function call(
    name: string,
    args: Record<string, unknown>,
    outcome: CallRecord["outcome"] = "ok",
  ) {
    const answer = await client.callTool({ name, arguments: args });
    expect(records).toStrictEqual([{ tool: name, outcome, ms: expect.any(Number) }]);
    return answer;
  }
  return { client, call, shots, records };
}

const shop = '~~~mermaid\nflowchart LR\nA --> B\n%%@relay 1\n%%@view shop "Shop"\n~~~\n';
const story = `~~~mermaid
flowchart LR
X --> Y
%%@relay 1
%%@step send "Submit order"
%%@state Y waiting "For confirmation"
%%@step paid "Paid"
%%@state Y done
~~~
`;
const both = shop + "\n".repeat(5) + story;
const broken = `${shop}\n${shop.replace('%%@view shop "Shop"', "%%@kind nobody client")}`;
const view = {
  path: "shop",
  title: "Shop",
  line: 1,
  parts: 2,
  wide: { width: 404, height: 72 },
  fit: { kind: "fits" },
  phone: { width: 224, height: 72, scrolls: false },
};
const summary = {
  version: 1,
  column: 1088,
  valid: true,
  message: "All selected diagrams are valid.",
  diagrams: [[view]],
  parts: 2,
  findings: [],
};
const phoneView = {
  path: "diagram",
  title: "",
  line: 12,
  parts: 2,
  wide: { width: 460, height: 108 },
  fit: { kind: "fits" },
  phone: { width: 168, height: 210, scrolls: false },
};
const findings =
  "document: 1 diagram, 2 parts, checked for a 1088 px column\n\n  shop   2 parts   404 x 72   phone 224 x 72";
const paste = "To open it, paste the Markdown into Playground.";
const image = { type: "image", data: "iVBORw==", mimeType: "image/png" };
const words = (text: string) => ({ type: "text", text });

test("the server describes four read-only tools", async () => {
  const { client } = await connect();
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name).sort()).toEqual([
    "check_diagram",
    "draw_diagram",
    "read_guide",
    "rename_part",
  ]);
  for (const tool of tools) {
    expect(tool.description).toMatch(/\S/);
    expect(tool.annotations?.readOnlyHint).toBe(true);
  }
});

test.each([
  [{}, "author"],
  [{ topic: "systems" }, "systems"],
] as const)("read_guide with %j returns the %s guide", async (args, topic) => {
  const { call } = await connect();
  expect(await call("read_guide", args)).toEqual({ content: [words(`Guide to ${topic}`)] });
});

test("check_diagram reports the requested column in text and structured content", async () => {
  const { call } = await connect();
  expect(await call("check_diagram", { markdown: shop, width: 480 })).toEqual({
    content: [
      words(
        "document: 1 diagram, 2 parts, checked for a 480 px column\n\n  shop   2 parts   224 x 72   phone 224 x 72",
      ),
    ],
    structuredContent: {
      ...summary,
      column: 480,
      diagrams: [[{ ...view, wide: { width: 224, height: 72 } }]],
    },
  });
});

test("rename_part changes only the run selected by line", async () => {
  const { call } = await connect();
  const args = { markdown: `${shop}\n${shop}`, part: "shop.A", new_id: "web", line: 8 };
  expect(await call("rename_part", args)).toEqual({
    content: [words(`${shop}\n${shop.replace("A --> B", "web --> B")}`)],
  });
});

test("draw_diagram draws the requested theme", async () => {
  const { call, shots } = await connect();
  await call("draw_diagram", { markdown: shop, theme: "press", mode: "dark" });
  expect(shots).toHaveLength(1);
  expect(shots[0]?.html).toMatch(
    /background:#111111.*@font-face\{font-family:"Relay Bitter".*<svg/,
  );
});

test("draw_diagram paints the requested phone step by line and links to both diagrams", async () => {
  const { call, shots } = await connect();
  const answer = await call("draw_diagram", {
    markdown: both,
    view: "line 12",
    step: "send",
    layout: "phone",
    mode: "dark",
  });
  expect(shots).toEqual([
    {
      name: "diagram.png",
      width: 328,
      height: 210,
      html: expect.stringMatching(/background:#141b19.*>For confirmation<\/text>/),
    },
  ]);
  const text = `document: 2 diagrams, 4 parts, checked for a 1088 px column

  shop      2 parts   404 x 72    phone 224 x 72
  line 12   2 parts   460 x 108   phone 168 x 210

Open it in Playground. Anyone with this link can read the diagrams and the comments in them: https://relay.test/#`;
  const block = answer.content[1];
  if (block?.type !== "text") throw new Error("Missing findings and link.");
  const fragment = block.text.slice(text.length);
  expect(await decodeLink(fragment)).toEqual({
    ok: true,
    value: `${shop}\n${story}`.replaceAll("~~~", "```"),
  });
  expect(answer).toEqual({
    content: [image, words(text + fragment)],
    structuredContent: { ...summary, parts: 4, diagrams: [[view], [phoneView]] },
  });
});

test.each([
  ["an address it can’t link to", "http://relay.test/"],
  ["a link too long for chat", `https://relay.test/${"x".repeat(8000)}`],
])("draw_diagram gives paste instructions with %s", async (_, playgroundUrl) => {
  const { call } = await connect({ playgroundUrl });
  expect(await call("draw_diagram", { markdown: shop })).toEqual({
    content: [image, words(`${findings}\n\n${paste}`)],
    structuredContent: summary,
  });
});

test.each([
  ["the first view", undefined],
  ["a missing view", "missing"],
] as const)("a broken document returns findings for %s", async (_, wanted) => {
  const { call, shots } = await connect();
  const args = wanted ? { markdown: broken, view: wanted } : { markdown: broken };
  const answer = await call("draw_diagram", args);
  const problem = "document:12 error E_REFERENCE Unknown node nobody.\n  Use one of: A, B.";
  const missing = wanted ? "There is no picture, because the document has a problem.\n\n" : "";
  expect(shots.map((shot) => shot.name)).toEqual(wanted ? [] : ["shop.png"]);
  expect(answer).toEqual({
    content: [...(wanted ? [] : [image]), words(`${findings}\n\n${problem}\n\n${missing}${paste}`)],
    structuredContent: {
      ...summary,
      valid: false,
      message: "Review the marked errors before publishing.",
      findings: [
        {
          code: "E_REFERENCE",
          severity: "error",
          message: "Unknown node nobody.",
          repair: "Use one of: A, B.",
          line: 12,
          column: 9,
          range: { start: 119, end: 125, line: 12, column: 9, endColumn: 15 },
          expected: ["A", "B"],
          actual: "nobody",
          block: 2,
          stage: "story",
        },
      ],
    },
  });
});

test.each([
  [
    "draw_diagram",
    { markdown: both, view: "absent" },
    "There is no diagram called absent. Use one of: shop, line 12.",
  ],
  [
    "draw_diagram",
    { markdown: story, step: "lost" },
    "There is no step called lost. Use one of: send, paid.",
  ],
  [
    "rename_part",
    { markdown: shop, part: '"\ud800".A', new_id: "B" },
    'The document has no part "\ufffd".A. Write a part as its diagram’s path, a dot and its ID, such as shop.orders.',
  ],
  [
    "rename_part",
    { markdown: shop, part: "shop.A", new_id: "B" },
    "The ID B already means another part in or around shop. Choose an ID that neither this view nor the one around it uses.",
  ],
  [
    "check_diagram",
    { markdown: "x".repeat(2 * 1024 * 1024 + 1) },
    "Document exceeds 2 MiB. Divide the document into smaller articles.",
  ],
] as const)("%s refuses with a repair ($2)", async (name, args, message) => {
  const { call, shots } = await connect();
  expect(await call(name, args, "refused")).toEqual({ isError: true, content: [words(message)] });
  expect(shots).toEqual([]);
});

test.each([
  ["read_guide", { topic: "other" }],
  ["check_diagram", { markdown: shop, width: 479 }],
  ["draw_diagram", { markdown: shop, layout: "compact" }],
  ["draw_diagram", { markdown: shop, theme: "dark" }],
  ["rename_part", { markdown: shop, part: "shop.A", new_id: "C", line: 0 }],
] as const)("%s rejects invalid arguments before running", async (name, args) => {
  const { client, records } = await connect();
  expect(await client.callTool({ name, arguments: args })).toEqual({
    isError: true,
    content: [{ type: "text", text: expect.stringMatching(/validation/i) }],
  });
  expect(records).toEqual([]);
});

const ordinary = "```mermaid\nflowchart LR\nA --> B\n```\n";
const unnamed = { ...summary, diagrams: [[{ ...view, path: "diagram", title: "" }]] };
const plainText =
  "document: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72";

test("check_diagram lists an ordinary flowchart", async () => {
  const { call } = await connect();
  expect(await call("check_diagram", { markdown: ordinary })).toEqual({
    content: [words(plainText)],
    structuredContent: unnamed,
  });
});

test("draw_diagram includes an ordinary flowchart in its picture and link", async () => {
  const { call } = await connect();
  const answer = await call("draw_diagram", { markdown: ordinary });
  const block = answer.content[1];
  if (block?.type !== "text") throw new Error("Missing findings and link.");
  const fragment = block.text.split("#").at(-1) ?? "";
  expect(await decodeLink(fragment)).toEqual({ ok: true, value: ordinary });
  expect(answer).toEqual({
    content: [
      image,
      words(
        `${plainText}\n\nOpen it in Playground. Anyone with this link can read the diagrams and the comments in them: https://relay.test/#${fragment}`,
      ),
    ],
    structuredContent: unnamed,
  });
});

test("rename_part edits an ordinary flowchart", async () => {
  const { call } = await connect();
  expect(
    await call("rename_part", { markdown: ordinary, part: "diagram.A", new_id: "web" }),
  ).toEqual({ content: [words("```mermaid\nflowchart LR\nweb --> B\n```\n")] });
});
