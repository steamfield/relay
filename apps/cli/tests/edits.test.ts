/** What extract and add write, how they report it, and when they must leave the file alone. */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { folder, relay } from "./helpers/cli";

const fence = (...lines: string[]) => ["```mermaid", ...lines, "```", ""].join("\n");
const shop = fence(
  "flowchart LR",
  "web[Website] --> api[Orders API]",
  "subgraph jobs[Background work]",
  "ship[Shipping] --> retry[Retry queue]",
  "end",
  "api --> ship",
  "api --> retry",
  "ship -->|Fulfilled| api",
  "%%@relay 1",
  '%%@view shop "Shop"',
);
const moving = ["shop", "--parts", "ship,retry", "--id", "dispatch", "--label", "Dispatch"];
const moved = `Moved 2 parts into shop.dispatch.
api → ship is now api → dispatch.
api → retry is now api → dispatch.
ship → api “Fulfilled” is now dispatch → api.
2 links from api to dispatch became one.
`;
/** Its group keeps a part when the other two move. */
const roomy = shop.replace("\nend\n", "\nbills[Billing]\nend\n");
const read = (cwd: string) => readFile(join(cwd, "a.md"), "utf8");

test("extract writes the file and says what moved, crosses and merged", async () => {
  const cwd = await folder({ "a.md": roomy });
  expect(await relay(["extract", "a.md", ...moving], { cwd })).toEqual({
    code: 0,
    stdout: moved,
    stderr: "",
  });
  const after = await read(cwd);
  expect(after).toContain("%%@view shop.dispatch");
  expect(after).toContain('dispatch["Dispatch"]');
});

test("extract gives a moved group's title to the new part", async () => {
  const cwd = await folder({ "a.md": shop });
  const run = await relay(["extract", "a.md", "shop", "--parts", "jobs", "--id", "dispatch"], {
    cwd,
  });
  expect(run.code).toBe(0);
  expect(await read(cwd)).toContain('dispatch["Background work"]');
});

test("extract from stdin prints only the document on stdout", async () => {
  const run = await relay(["extract", "-", ...moving], { stdin: roomy });
  expect(run.code).toBe(0);
  expect(run.stderr).toBe(moved);
  expect(run.stdout).toMatch(/^```mermaid\nflowchart LR\n/);
  expect(run.stdout).not.toContain("Moved 2 parts");
});

test("extract as JSON has the links by their ends", async () => {
  const run = await relay(["extract", "-", ...moving, "--json"], { stdin: roomy });
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toEqual({
    ok: true,
    file: "stdin",
    view: "shop.dispatch",
    crossing: [
      { from: "api", to: "ship", label: "", now: { from: "api", to: "dispatch" } },
      { from: "api", to: "retry", label: "", now: { from: "api", to: "dispatch" } },
      { from: "ship", to: "api", label: "Fulfilled", now: { from: "dispatch", to: "api" } },
    ],
    merged: [{ from: "api", to: "dispatch", count: 2 }],
    edits: expect.arrayContaining([
      {
        line: expect.any(Number),
        column: expect.any(Number),
        from: expect.any(String),
        to: expect.any(String),
      },
    ]),
    markdown: expect.stringContaining("%%@view shop.dispatch"),
  });
});

test.each([
  [
    "a part that isn't there",
    ["shop", "--parts", "nobody", "--id", "x"],
    1,
    "There is no part nobody in shop.",
  ],
  ["a view that isn't there", ["books", "--parts", "ship", "--id", "x"], 1, "books"],
  [
    "an ID in use",
    ["shop", "--parts", "ship", "--id", "web"],
    1,
    "a.md:3 This view already uses web.",
  ],
  ["no parts", ["shop", "--parts", "", "--id", "x"], 2, "--parts"],
])("extract refuses %s and leaves the file", async (_, args, code, words) => {
  const cwd = await folder({ "a.md": roomy });
  const run = await relay(["extract", "a.md", ...args], { cwd });
  expect(run.code).toBe(code);
  expect(run.stdout).toBe("");
  expect(run.stderr).toContain(words);
  expect(await read(cwd)).toBe(roomy);
});

test("two diagrams of one name need --line", async () => {
  const cwd = await folder({ "a.md": `${roomy}\nAgain\n\n${roomy}` });
  const run = await relay(["extract", "a.md", ...moving], { cwd });
  expect(run.code).toBe(2);
  expect(run.stderr).toContain("start on lines 1 and 17 of a.md. Rerun with --line <n>.");
  expect((await relay(["extract", "a.md", ...moving, "--line", "17"], { cwd })).code).toBe(0);
  expect((await read(cwd)).startsWith(roomy)).toBe(true);
});

test("add writes a diagram inside a part and says what to replace", async () => {
  const cwd = await folder({ "a.md": shop });
  const run = await relay(["add", "a.md", "shop.api", "--type", "flowchart"], { cwd });
  const lines = (await read(cwd)).split("\n");
  const start = lines.indexOf("```mermaid", 1) + 1;
  const words = lines.findIndex((line) => line.includes("New part")) + 1;
  expect(run).toEqual({
    code: 0,
    stdout: `Added shop.api on line ${start}. Replace “New part” on line ${words}.\n`,
    stderr: "",
  });
});

test.each([
  ["web", "web"],
  ["none", undefined],
])("add takes --neighbors %s", async (neighbors, expected) => {
  const run = await relay(
    ["add", "-", "shop.api", "--type", "sequence", "--neighbors", neighbors, "--json"],
    {
      stdin: shop,
    },
  );
  const { markdown, select, ...report } = JSON.parse(run.stdout);
  expect(report).toMatchObject({
    ok: true,
    file: "stdin",
    view: "shop.api",
    line: expect.any(Number),
  });
  expect(select).toEqual({
    line: expect.any(Number),
    column: expect.any(Number),
    text: "What happens first?",
  });
  const inside = markdown.slice(markdown.lastIndexOf("```mermaid"));
  expect(/^participant (web|ship|retry)$/m.exec(inside)?.[1]).toBe(expected);
});

test.each([
  ["an unknown type", ["shop.api", "--type", "poem"], 2, "--type"],
  ["a part that isn't there", ["shop.nobody", "--type", "state"], 1, "nobody"],
  [
    "a neighbor without a link",
    ["shop.web", "--type", "flowchart", "--neighbors", "ship"],
    1,
    "ship",
  ],
])("add refuses %s and leaves the file", async (_, args, code, words) => {
  const cwd = await folder({ "a.md": shop });
  const run = await relay(["add", "a.md", ...args], { cwd });
  expect(run.code).toBe(code);
  expect(run.stderr).toContain(words);
  expect(await read(cwd)).toBe(shop);
});

test("add refuses a part that already has a diagram", async () => {
  const stdin = (await relay(["add", "-", "shop.api", "--type", "state"], { stdin: shop })).stdout;
  const run = await relay(["add", "-", "shop.api", "--type", "state"], { stdin });
  expect(run).toMatchObject({ code: 1, stdout: "" });
  expect(run.stderr).toContain("This part already has a diagram.");
});
