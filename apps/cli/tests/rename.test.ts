/** What rename edits, how it reports each place, and when it must leave the file alone. */

import { chmod, glob, readdir, readFile, readlink, stat, symlink } from "node:fs/promises";
import { join } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { Host } from "../src/services/host";
import { Source } from "../src/services/source";
import { folder, relay } from "./helpers/cli";

const shop = (id: string) =>
  [
    "\uFEFF# orders",
    "```mermaid",
    "flowchart LR",
    `web --> ${id}[Orders]`,
    "%%@relay 1",
    '%%@view shop "Shop"',
    `%%@subtitle ${id} "orders"`,
    "```",
    "```mermaid",
    "flowchart LR",
    "pay --> web",
    "%%@relay 1",
    `%%@view shop.${id}`,
    "```",
    "```mermaid",
    "flowchart LR",
    "cart --> sales",
    "%%@relay 1",
    "%%@view shop.web",
    `%%@same sales shop.${id}`,
    "```",
  ].join("\r\n");

test("rename through a symlink updates every reference and preserves permissions, BOM and CRLF", async () => {
  const cwd = await folder({ "shop.md": shop("orders") });
  const target = join(cwd, "shop.md");
  const link = join(cwd, "link.md");
  await chmod(target, 0o640);
  await symlink("shop.md", link);
  const run = await relay(["rename", "link.md", "shop.orders", "purchases", "--json"], { cwd });
  expect(run.code).toBe(0);
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toEqual({
    ok: true,
    file: "link.md",
    edits: [
      { line: 4, column: 9, from: "orders", to: "purchases" },
      { line: 7, column: 13, from: "orders", to: "purchases" },
      { line: 13, column: 14, from: "orders", to: "purchases" },
      { line: 20, column: 20, from: "orders", to: "purchases" },
    ],
  });
  expect(await readlink(link)).toBe("shop.md");
  expect(await readFile(target)).toEqual(Buffer.from(shop("purchases")));
  expect((await stat(target)).mode & 0o777).toBe(0o640);
  expect((await readdir(cwd)).sort()).toEqual(["link.md", "shop.md"]);
});

const plain = "```mermaid\nflowchart LR\nA --> B\n```\n";
const marked = "```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n```";

test("stdin changes the selected ordinary diagram and keeps the note out of the Markdown", async () => {
  const stdin = `\uFEFF# Notes\r\n${plain}${marked}`;
  expect(await relay(["rename", "-", "diagram.A", "C", "--line", "2"], { stdin })).toEqual({
    code: 0,
    stdout: `\uFEFF# Notes\r\n\`\`\`mermaid\nflowchart LR\nC --> B\n\`\`\`\n${marked}`,
    stderr: "Renamed diagram.A to C in 1 place.\n",
  });
});

const tables = (item: string) =>
  [
    "```mermaid",
    "erDiagram",
    'customer ||--o{ "Order line" : buys',
    "%%@relay 1",
    '%%@view shop "Shop"',
    "```",
    "```mermaid",
    "erDiagram",
    `${item} ||--|| item : has`,
    "%%@relay 1",
    '%%@view shop."Order line"',
    "```",
    "",
  ].join("\n");
const original = tables('"Bill item"');
const again = "\nAgain\n\n";
const repeated = original + again + original;
const part = 'shop."Order line"."Bill item"';

test("ambiguous paths name both fences and leave both runs untouched", async () => {
  const cwd = await folder({ "a.md": repeated });
  expect(await relay(["rename", "a.md", part, "sku"], { cwd })).toEqual({
    code: 2,
    stdout: "",
    stderr:
      "relay: Diagrams with that path start on lines 7 and 22 of a.md. Rerun with --line <n>.\n",
  });
  expect(await readFile(join(cwd, "a.md"), "utf8")).toBe(repeated);
});

test("--line picks a quoted nested part by the start of its diagram and JSON includes the edited stdin", async () => {
  const run = await relay(["rename", "-", part, "sku", "--line", "22", "--json"], {
    stdin: repeated,
  });
  expect(run.code).toBe(0);
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toEqual({
    ok: true,
    file: "stdin",
    edits: [{ line: 24, column: 1, from: '"Bill item"', to: "sku" }],
    markdown: original + again + tables("sku"),
  });
});

const broken = `${shop("orders")}\n\`\`\`mermaid\nflowchart LR\npage[Page\n%%@relay 1\n%%@view shop.web.cart\n\`\`\``;

test.each([
  {
    why: "the ID is taken",
    source: shop("orders"),
    path: "shop.orders",
    next: "web",
    diagnostic: "E_CONFLICT",
    message: "a.md:4 The ID web already means another part in or around shop.",
    repair: "Choose an ID that neither this view nor the one around it uses.",
  },
  {
    why: "the part is missing",
    source: marked,
    path: "diagram.unknown",
    next: "C",
    diagnostic: "E_REFERENCE",
    message: "There is no part unknown in diagram.",
    repair: "Choose a node or a named group of a view.",
  },
  {
    why: "a nested view has an error",
    source: broken,
    path: "shop.orders",
    next: "next",
    diagnostic: "E_SYNTAX",
    message: "a.md:24 Unclosed node label: the `[` has no closing `]`.",
    repair: "Add ] to close it.",
  },
])(
  "rename leaves the bytes alone when $why",
  async ({ source, path, next, diagnostic, message, repair }) => {
    const cwd = await folder({ "a.md": source });
    const run = await relay(["rename", "a.md", path, next, "--json"], { cwd });
    expect(run.code).toBe(1);
    expect(run.stderr).toBe("");
    expect(JSON.parse(run.stdout)).toEqual({
      ok: false,
      error: { code: "RenameRefused", diagnostic, message, repair },
    });
    expect(await readFile(join(cwd, "a.md"))).toEqual(Buffer.from(source));
    expect(await readdir(cwd)).toEqual(["a.md"]);
  },
);

test("the same ID succeeds with no edits and no file replacement", async () => {
  const cwd = await folder({ "a.md": marked });
  const path = join(cwd, "a.md");
  const before = await stat(path);
  const run = await relay(["rename", "a.md", "diagram.A", "A", "--json"], { cwd });
  expect(run.code).toBe(0);
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toEqual({ ok: true, file: "a.md", edits: [] });
  expect((await stat(path)).ino).toBe(before.ino);
  expect(await readFile(path, "utf8")).toBe(marked);
});

test("a writable folder does not let rename overwrite a read-only file", async () => {
  const cwd = await folder({ "a.md": marked });
  const path = join(cwd, "a.md");
  await chmod(path, 0o444);
  expect(await relay(["rename", "a.md", "diagram.A", "C"], { cwd })).toEqual({
    code: 2,
    stdout: "",
    stderr:
      "relay: You have no permission to write a.md. Check the path and who may write there.\n",
  });
  expect(await readFile(path, "utf8")).toBe(marked);
  expect(await readdir(cwd)).toEqual(["a.md"]);
});

test("a stale replacement keeps the author's new bytes and removes its temporary copy", async () => {
  const cwd = await folder({ "a.md": shop("newest") });
  const host = Host.layer({
    glob,
    cwd,
    platform: process.platform,
    guides: cwd,
    previewPage: cwd,
    previewReady: () => {},
    version: "test",
    readStdin: async () => Buffer.alloc(0),
    openUrl: async () => {},
    logLine: () => {},
  });
  const replace = Effect.runPromise(
    Effect.gen(function* () {
      const source = yield* Source;
      yield* source.replace("a.md", shop("orders"), shop("purchases"));
    }).pipe(Effect.provide(Source.layer), Effect.provide(host), Effect.provide(NodeServices.layer)),
  );
  await expect(replace).rejects.toMatchObject({
    _tag: "InputError",
    message: "a.md changed while Relay was working.",
    repair: "Run it again.",
  });
  expect(await readFile(join(cwd, "a.md"))).toEqual(Buffer.from(shop("newest")));
  expect(await readdir(cwd)).toEqual(["a.md"]);
});

test("columns count from the start of the line when lines end with carriage returns alone", async () => {
  const run = await relay(["rename", "-", "diagram.A", "C", "--json"], {
    stdin: marked.replaceAll("\n", "\r"),
  });
  expect(JSON.parse(run.stdout)).toMatchObject({
    edits: [{ line: 3, column: 1, from: "A", to: "C" }],
  });
});

test("a bare part ID gets a usable path and the lines of both unnamed diagrams", async () => {
  const source = "~~~mermaid\nflowchart LR\nshop --> courier\n~~~\n".repeat(2);
  const cwd = await folder({ "a.md": source });
  const run = await relay(["rename", "a.md", "shop", "store"], { cwd });
  expect(run.code).toBe(1);
  expect(run.stderr).toContain("diagram.shop");
  expect(run.stderr).toMatch(/1 and 5/);
  expect(run.stderr).toContain("--line");
  expect(await readFile(join(cwd, "a.md"), "utf8")).toBe(source);
});

test("a repeated path needs --line even when only one diagram has the part", async () => {
  const stdin = plain + plain.replace("A --> B", "shop --> courier");
  const run = await relay(["rename", "-", "shop", "store"], { stdin });
  expect(run.stderr).toMatch(/diagram\.shop \(line 5\).*--line/);
  const retry = await relay(["rename", "-", "diagram.shop", "store", "--line", "5"], { stdin });
  expect(retry.stdout).toBe(stdin.replace("shop", "store"));
});

test("rename suggests only real parts and spells quoted view names", async () => {
  const stdin = `${marked}\n\nNext\n\n${marked.replace("%%@relay 1", '%%@relay 1\n%%@view "api.v2" "API"')}`;
  const { stderr } = await relay(["rename", "-", "A", "X"], { stdin });
  expect(stderr).toContain("diagram.A");
  expect(stderr).toContain('"api.v2".A');
  const typo = await relay(["rename", "-", "missing", "X"], { stdin });
  expect(typo.stderr).toContain("diagram");
  expect(typo.stderr).toContain('"api.v2"');
  expect(typo.stderr).not.toContain("diagram.missing");
});

test.each([
  ["# Notes", /mermaid fence/i],
  [`${plain}\n~~~mermaid\nflowchart LR\nA[Shop\n%%@relay 1\n~~~`, /Unclosed node label/],
])("rename explains why there is no usable path in %s", async (stdin, reason) => {
  const run = await relay(["rename", "-", "A", "X"], { stdin });
  expect(run.code).toBe(1);
  expect(run.stderr).toMatch(reason);
  expect(run.stderr).not.toContain("diagram.A");
});

test("a warning in an ordinary diagram does not hide a usable rename path", async () => {
  const broken = plain.replace("A --> B", "A[Oops");
  const run = await relay(["rename", "-", "A", "X"], { stdin: plain + broken });
  expect(run.stderr).toContain("diagram.A");
  const alone = await relay(["rename", "-", "A", "X"], { stdin: broken });
  expect(alone.stderr).toContain("Unclosed node label");
});

test("rename keeps a usable --line when suggesting a part", async () => {
  const run = await relay(["rename", "-", "A", "X", "--line", "5"], { stdin: plain.repeat(2) });
  expect(run.stderr).toContain("diagram.A (line 5)");
  expect(run.stderr).not.toContain("--line");
});
