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
  phoneWidth: 328,
  skipped: [],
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
  "document: 1 diagram, 2 parts, checked for a 1088 px column\n\n  shop   2 parts   404 x 72   phone 224 x 72 of 328";
const paste = "To open it, paste the Markdown into Playground.";
const image = { type: "image", data: "iVBORw==", mimeType: "image/png" };
const words = (text: string) => ({ type: "text", text });

test("the server describes six read-only tools", async () => {
  const { client } = await connect();
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name).sort()).toEqual([
    "add_diagram_inside",
    "check_diagram",
    "draw_diagram",
    "extract_parts",
    "read_guide",
    "rename_part",
  ]);
  expect(tools.find(({ name }) => name === "draw_diagram")?.description).toContain("line N");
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
        "document: 1 diagram, 2 parts, checked for a 480 px column\n\n  shop   2 parts   224 x 72   phone 224 x 72 of 328",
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

  shop      2 parts   404 x 72    phone 224 x 72 of 328
  line 12   2 parts   460 x 108   phone 168 x 210 of 328

Open it in Playground. Anyone with this link can read the diagrams and the comments in them: https://relay.test/#`;
  const block = answer.content[1];
  if (block?.type !== "text") throw new Error("Missing findings and link.");
  const fragment = block.text.slice(text.length);
  expect(fragment).toMatch(/\?fence=2&view=diagram&step=send$/);
  expect(await decodeLink(fragment)).toEqual({
    ok: true,
    value: `${shop}\n${story}`.replaceAll("~~~", "```"),
  });
  expect(answer).toEqual({
    content: [image, words(text + fragment)],
    structuredContent: {
      ...summary,
      parts: 4,
      diagrams: [[view], [phoneView]],
      link: `https://relay.test/#${fragment}`,
      picture: { view: "diagram", line: 12, step: "send", layout: "phone", drawn: true },
    },
  });
});

test.each([
  ["an address it can’t link to", "http://relay.test/", /RELAY_PLAYGROUND_URL isn’t an address/],
  [
    "a link too long for chat",
    `https://relay.test/${"x".repeat(8000)}`,
    /some chat apps cut long links/,
  ],
])("draw_diagram says why there’s no link with %s", async (_, playgroundUrl, reason) => {
  const { call } = await connect({ playgroundUrl });
  const answer = await call("draw_diagram", { markdown: shop });
  expect(answer.content.at(-1)).toMatchObject({ text: expect.stringMatching(reason) });
  expect(answer).toEqual({
    content: [image, { type: "text", text: expect.stringContaining(paste) }],
    structuredContent: {
      ...summary,
      picture: { view: "shop", line: 1, layout: "wide", drawn: true },
    },
  });
});

test.each([
  ["the first view", undefined],
  ["a missing view", "missing"],
] as const)("a broken document returns findings for %s", async (_, wanted) => {
  const { call, shots } = await connect();
  const args = wanted ? { markdown: broken, view: wanted } : { markdown: broken };
  const answer = await call("draw_diagram", args, wanted ? "refused" : "ok");
  const problem = "document:12 error E_REFERENCE Unknown node nobody.\n  Use one of: A, B.";
  const missing = wanted ? "There is no diagram called missing. Use one of: shop.\n\n" : "";
  expect(shots.map((shot) => shot.name)).toEqual(wanted ? [] : ["shop.png"]);
  expect(answer).toEqual({
    ...(wanted && { isError: true }),
    content: [...(wanted ? [] : [image]), words(`${findings}\n\n${problem}\n\n${missing}${paste}`)],
    structuredContent: {
      ...summary,
      ...(!wanted && { picture: { view: "shop", line: 1, layout: "wide", drawn: true } }),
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
  "document: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72 of 328";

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
    structuredContent: {
      ...unnamed,
      picture: { view: "diagram", line: 1, layout: "wide", drawn: true },
      link: `https://relay.test/#${fragment}`,
    },
  });
});

test("rename_part edits an ordinary flowchart", async () => {
  const { call } = await connect();
  expect(
    await call("rename_part", { markdown: ordinary, part: "diagram.A", new_id: "web" }),
  ).toEqual({ content: [words("```mermaid\nflowchart LR\nweb --> B\n```\n")] });
});

const unsupported = "~~~mermaid\nC4Context\n~~~\n";
const leftOut = {
  block: 1,
  line: 1,
  type: "C4Context",
  reason: "Relay doesn’t draw this type of diagram.",
};

test("a partial drawing links to the chosen fence and lists the one left out", async () => {
  const { call } = await connect();
  const answer = await call("draw_diagram", { markdown: unsupported + shop, view: "shop" });
  const text = answer.content[1];
  if (text?.type !== "text") throw new Error("Missing link.");
  const link = text.text.split(" ").at(-1);
  expect(link).toMatch(/^https:\/\/relay\.test\/#playground\/v1\/[\w-]+\?fence=1&view=shop$/);
  expect(text.text).toContain(
    "document:1 skipped C4Context. Relay doesn’t draw this type of diagram.",
  );
  expect(answer.structuredContent).toEqual({
    ...summary,
    diagrams: [[{ ...view, line: 4 }]],
    skipped: [leftOut],
    link,
    picture: { view: "shop", line: 4, layout: "wide", drawn: true },
  });
});

test.each([
  ["only a skipped fence", unsupported, undefined],
  ["a requested skipped fence", unsupported + shop, "line 1"],
] as const)("draw_diagram returns the report as an error for %s", async (_, markdown, view) => {
  const { call, shots } = await connect();
  const answer = await call("draw_diagram", { markdown, view }, "refused");
  expect(answer).toMatchObject({
    isError: true,
    structuredContent: { skipped: [leftOut], findings: [] },
    content: [words(expect.stringContaining("document:1 skipped C4Context."))],
  });
  expect(shots).toEqual([]);
});

test("a shared view path is refused with both usable lines", async () => {
  const { call, shots } = await connect();
  expect(
    await call("draw_diagram", { markdown: `${shop}\nText.\n\n${shop}`, view: "shop" }, "refused"),
  ).toEqual({
    isError: true,
    content: [
      words("2 diagrams are called shop. Use the line of the one you mean: line 1, line 10."),
    ],
  });
  expect(shots).toEqual([]);
});

test.each(["check_diagram", "draw_diagram"])(
  "%s refuses bare Mermaid with the exact fenced replacement",
  async (tool) => {
    const { call, shots } = await connect();
    const markdown = "flowchart LR\n  A --> B\n";
    expect(await call(tool, { markdown }, "refused")).toEqual({
      isError: true,
      content: [
        words(
          "Put the diagram in a mermaid fence. Use this Markdown:\n\n```mermaid\nflowchart LR\n  A --> B\n```",
        ),
      ],
    });
    expect(shots).toEqual([]);
  },
);

test.each(["check_diagram", "draw_diagram"])(
  "%s keeps the report for ordinary prose",
  async (tool) => {
    const { call } = await connect();
    const answer = await call(tool, { markdown: "# Notes\n\nNo diagrams here." });
    expect(answer.structuredContent).toEqual({
      ...summary,
      valid: false,
      diagrams: [],
      parts: 0,
      message: "No diagrams found. Add a mermaid fence with a diagram Relay draws.",
    });
    expect(answer.isError).toBeUndefined();
  },
);

test("a skipped fence doesn't hide the lines that resolve an ambiguous name", async () => {
  const { call } = await connect();
  const markdown = `${shop}${unsupported}${shop}`;
  const answer = await call("draw_diagram", { markdown, view: "shop" }, "refused");
  expect(answer.content).toEqual([
    words(expect.stringContaining("Use the line of the one you mean: line 1, line 10.")),
  ]);
  expect(answer.structuredContent).toMatchObject({ skipped: [{ ...leftOut, block: 2, line: 7 }] });
});

test("rename_part asks for line even when only one unnamed diagram has the part", async () => {
  const { call } = await connect();
  const markdown = ordinary + ordinary.replace("A --> B", "shop --> courier");
  const args = { markdown, part: "shop", new_id: "store" };
  expect(await call("rename_part", args, "refused")).toMatchObject({
    isError: true,
    content: [{ type: "text", text: expect.stringMatching(/diagram\.shop \(line 5\).*Pass line/) }],
  });
});

test("rename_part gives a usable path for an unnamed view in the text reply", async () => {
  const { call } = await connect();
  const args = { markdown: story, part: "X", new_id: "Store" };
  const reply = await call("rename_part", args, "refused");
  expect(reply).toMatchObject({
    isError: true,
    content: [{ type: "text", text: expect.stringContaining("diagram.X") }],
  });
});

test.each([
  ["# Notes", /mermaid fence/i],
  ["~~~mermaid\nflowchart LR\nA[Shop\n%%@relay 1\n~~~", /Unclosed node label/],
])("rename_part explains missing diagrams in %s", async (markdown, reason) => {
  const { call } = await connect();
  const args = { markdown, part: "A", new_id: "X" };
  expect(await call("rename_part", args, "refused")).toMatchObject({
    isError: true,
    content: [{ type: "text", text: expect.stringMatching(reason) }],
  });
});

test("a malformed part path gives a readable error and a real view name", async () => {
  const { call } = await connect();
  const args = { markdown: shop, part: '"\ud800".A', new_id: "B" };
  expect(await call("rename_part", args, "refused")).toMatchObject({
    isError: true,
    content: [{ type: "text", text: expect.stringMatching(/has no part "\ufffd"\.A\..*shop/) }],
  });
});

test("rename_part suggests a usable path despite an unrelated warning", async () => {
  const { call } = await connect();
  const markdown = ordinary + ordinary.replace("A --> B", "A[Oops");
  const reply = await call("rename_part", { markdown, part: "A", new_id: "X" }, "refused");
  expect(reply.content).toEqual([words(expect.stringContaining("diagram.A"))]);
});

test("rename_part keeps the requested line when suggesting a part", async () => {
  const { call } = await connect();
  const args = { markdown: ordinary.repeat(2), part: "A", new_id: "X", line: 5 };
  const reply = await call("rename_part", args, "refused");
  expect(reply.content).toEqual([words(expect.stringMatching(/Use diagram\.A \(line 5\)\.$/))]);
});
