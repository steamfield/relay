/** The tools that split a system and explain a part, as an MCP client sees them. */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { expect, onTestFinished, test } from "vitest";
import { createServer } from "../src/mcp/server";

async function call(name: string, args: Record<string, unknown>) {
  const server = createServer({
    version: "0.0.0",
    playgroundUrl: "https://relay.test/",
    guide: async () => "",
    paint: async () => new Uint8Array(),
    log: () => {},
  });
  const client = new Client({ name: "relay-test", version: "0.0.0" });
  const [app, tools] = InMemoryTransport.createLinkedPair();
  onTestFinished(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(tools);
  await client.connect(app);
  return client.callTool({ name, arguments: args });
}

const shop = `~~~mermaid
flowchart LR
web --> api
api --> ship
ship -->|Fulfilled| api
ship --> retry
%%@relay 1
%%@view shop "Shop"
~~~
`;
const extract = { markdown: shop, view: "shop", parts: ["ship", "retry"], id: "dispatch" };

test("extract_parts returns the document, then what crosses", async () => {
  const { content, isError } = await call("extract_parts", { ...extract, label: "Dispatch" });
  expect(isError).toBeFalsy();
  expect(content).toEqual([
    { type: "text", text: expect.stringContaining("%%@view shop.dispatch") },
    {
      type: "text",
      text: "Moved 2 parts into shop.dispatch.\napi → ship is now api → dispatch.\nship → api “Fulfilled” is now dispatch → api.",
    },
  ]);
});

test("add_diagram_inside returns the document, then what to replace", async () => {
  const { content } = await call("add_diagram_inside", {
    markdown: shop,
    part: "shop.api",
    type: "sequence",
    neighbors: ["web"],
  });
  expect(content).toEqual([
    { type: "text", text: expect.stringContaining("%%@view shop.api") },
    {
      type: "text",
      text: expect.stringMatching(
        /^Added shop\.api on line 11\. Replace “What happens first\?” on line \d+\.$/,
      ),
    },
  ]);
});

test.each([
  [
    "extract_parts",
    { ...extract, id: "web" },
    "This view already uses web.",
    "Choose an unused ID.",
  ],
  ["extract_parts", { ...extract, view: "books" }, "books", ""],
  ["add_diagram_inside", { markdown: shop, part: "shop.nobody", type: "state" }, "nobody", ""],
])("%s says why it refuses, and how to go on", async (name, args, message, repair) => {
  const { content, isError } = await call(name, args);
  expect(isError).toBe(true);
  expect(JSON.stringify(content)).toContain(message);
  expect(JSON.stringify(content)).toContain(repair);
});
