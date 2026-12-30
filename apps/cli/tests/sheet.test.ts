/** The page, PNG files and diagnostics a sheet leaves behind. */

import { chmod, mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { expectFailure, folder, relay } from "./helpers/cli";

const shop = new URL("../../landing/src/diagrams/shop.md", import.meta.url);
const views = [
  "shop",
  "shop.web",
  "shop.web.checkout",
  "shop.mobile",
  "shop.mobile.sync",
  "shop.edge",
  "shop.accounts",
  "shop.orders",
  "shop.orders.payclient",
  "shop.orders.http",
  "shop.orders.writer",
  "shop.orders.db",
  "shop.stripe",
  "shop.catalog",
  "shop.catalog.search",
  "shop.background",
  "shop.background.fulfil",
  "shop.background.notify",
  "shop.reporting",
  "shop.reporting.dashboards",
];

const env = {
  PATH: process.env.PATH ?? "",
  HOME: process.env.HOME ?? "",
  CHROME_PATH: process.env.CHROME_PATH ?? "",
};

async function dimensions(path: string) {
  const png = await readFile(path);
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test("the shop page and the saved PNG headers agree with every reported picture", async () => {
  const cwd = await folder({ "shop.md": await readFile(shop) });
  const out = join(cwd, "drawings");
  await mkdir(out);
  await writeFile(join(out, "index.html"), "old page");
  await writeFile(join(out, "shop.png"), "old picture");
  await writeFile(join(out, "other.png"), "keep me");
  const run = await relay(["sheet", "shop.md", "--out", "drawings", "--png", "--json"], {
    cwd,
    env,
  });
  expect(run.stderr).toBe("");
  expect(run.code, run.stdout).toBe(0);
  const report = JSON.parse(run.stdout);
  expect(report).toMatchObject({
    ok: true,
    valid: true,
    passed: true,
    pngRequested: true,
    file: "shop.md",
    page: "drawings/index.html",
    column: 1088,
  });
  const html = await readFile(join(out, "index.html"), "utf8");
  expect([...html.matchAll(/<p>([^·]+) ·/g)].map((match) => match[1])).toEqual(views);
  const sizes = [...html.matchAll(/<img [^>]*width="(\d+)" height="(\d+)"/g)].map(([, w, h]) => ({
    width: Number(w),
    height: Number(h),
  }));
  expect(sizes).toHaveLength(views.length);
  expect(report.pictures).toHaveLength(views.length);
  for (const [i, view] of views.entries()) {
    const name = `${view}.png`;
    expect(report.pictures[i]).toEqual({ name, file: `drawings/${name}`, ...sizes[i] });
    expect(await dimensions(join(out, name))).toEqual(sizes[i]);
  }
  expect(await readFile(join(out, "other.png"), "utf8")).toBe("keep me");
});

const mixed = [
  "```mermaid",
  "flowchart LR",
  "A --> B",
  "%%@relay 1",
  '%%@view "商品" "Shop & Goods"',
  "```",
  "```mermaid",
  "sequenceDiagram",
  "%%@relay 1",
  '%%@view "api.v2" "API"',
  "A->>B: Hi",
  "```",
].join("\n");

test("dark phone drawings keep quoted paths readable on the page and escaped on disk", async () => {
  const cwd = await folder();
  const run = await relay(["sheet", "-", "--out", "out", "--phone", "--mode", "dark", "--png"], {
    cwd,
    env,
    stdin: mixed,
  });
  expect(run.stderr).toBe("");
  expect(run.code).toBe(0);
  expect(run.stdout).toMatch(/^stdin: 2 diagrams, 4 parts, checked for a 1088 px column/);
  expect(run.stdout.split("\n\n").at(-1)).toBe(
    "out/index.html\nout/%E5%95%86%E5%93%81.png\nout/api%2Ev2.png\n",
  );
  const out = join(cwd, "out");
  expect((await readdir(out)).sort()).toEqual([
    "%E5%95%86%E5%93%81.png",
    "api%2Ev2.png",
    "index.html",
  ]);
  const html = await readFile(join(out, "index.html"), "utf8");
  expect(html).toContain("background:#141b19");
  expect(html).toContain("drawn for a phone");
  expect(html).toContain("Shop &amp; Goods");
  expect(html).toContain("&quot;商品&quot; · 2 parts · phone");
  expect(html).toContain("&quot;api.v2&quot; · 2 parts, 1 message · phone");
  const drawings = [...html.matchAll(/src="data:image\/svg\+xml,([^"]+)"/g)];
  expect(drawings).toHaveLength(2);
  for (const [, svg] of drawings) {
    const drawing = decodeURIComponent(svg ?? "");
    expect(drawing).toContain('data-layout="compact"');
    expect(drawing).toContain('fill="#141b19" data-fill="paper"');
  }
});

const good = '```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n%%@view good "Good"\n```';
const bad = '```mermaid\nflowchart LR\npage[Page\n%%@relay 1\n%%@view bad "Bad"\n```';
const args = ["sheet", "-", "--out", "out"];

test.each([
  [
    "--theme neon",
    '"neon" doesn’t work for --theme. Expected "switchboard" | "press" | "blueprint" | "transit" | "blocks".',
  ],
  ["--mode sepia", '"sepia" doesn’t work for --mode. Expected "light" | "dark".'],
])("sheet rejects %s and shows the available choices", async (flags, message) => {
  await expectFailure([...args, ...flags.split(" ")], {
    code: "Usage",
    message,
    repair:
      "Usage: relay sheet <file> --out <folder> [--png] [--width <px>] [--phone] [--mode light|dark] [--theme switchboard|press|blueprint|transit|blocks] [--json]",
  });
});

test("sheet draws the page and the diagram in Press", async () => {
  const cwd = await folder();
  const run = await relay([...args, "--theme", "press", "--mode", "dark"], { cwd, stdin: good });
  expect(run.code).toBe(0);
  expect(run.stderr).toBe("");
  const html = await readFile(join(cwd, "out/index.html"), "utf8");
  expect(html).toContain("background:#111111");
  expect(html).toContain("Relay%20Bitter");
});

test("a broken diagram still leaves a page with the good drawing at the requested width", async () => {
  const cwd = await folder();
  const run = await relay([...args, "--width", "560", "--json"], {
    cwd,
    stdin: `${good}\n\nText\n\n${bad}`,
  });
  expect(run.code).toBe(1);
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toMatchObject({
    ok: true,
    valid: false,
    passed: false,
    file: "stdin",
    column: 560,
    parts: 2,
    diagrams: [[{ path: "good" }]],
    findings: [{ code: "E_SYNTAX", line: 12, severity: "error" }],
    page: "out/index.html",
    pictures: [],
  });
  expect(await readdir(join(cwd, "out"))).toEqual(["index.html"]);
  const html = await readFile(join(cwd, "out/index.html"), "utf8");
  expect(html).toContain("1 diagram, 2 parts, checked for a 560 px column");
  expect(html.match(/<img alt="[^"]+"/g)).toEqual(['<img alt="Good"']);
});

test.each([
  {
    browser: "missing",
    code: "BrowserMissing",
    message: (path: string) =>
      `Relay found no browser to take pictures with. It looked for ${path}. The page is at out/index.html.`,
    repair: "Install Chrome or Edge, or set CHROME_PATH to where one is.",
  },
  {
    browser: "quit",
    code: "BrowserFailed",
    message: () =>
      "The browser quit at good, after 0 of 1 pictures. The page is at out/index.html.",
    repair: "A sandbox may be blocking it. Run this outside the sandbox, or open the page.",
  },
])("the page survives a browser failure ($browser)", async ({ browser, code, message, repair }) => {
  const cwd = await folder({ quit: "#!/bin/sh\nexit 1\n" });
  await chmod(join(cwd, "quit"), 0o755);
  const path = join(cwd, browser);
  const run = await relay([...args, "--png", "--json"], {
    cwd,
    stdin: good,
    env: { CHROME_PATH: path },
  });
  expect(run.code).toBe(2);
  expect(run.stderr).toBe("");
  expect(JSON.parse(run.stdout)).toEqual({
    ok: false,
    error: { code, message: message(path), repair },
  });
  expect(await readdir(join(cwd, "out"))).toEqual(["index.html"]);
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toContain('<img alt="Good"');
});

test("a file in place of the output folder is reported and left intact", async () => {
  const cwd = await folder({ out: "keep me" });
  expect(await relay(args, { cwd, stdin: good })).toEqual({
    code: 2,
    stdout: "",
    stderr:
      "relay: Relay could not write out/index.html. Check the path and who may write there.\n",
  });
  expect(await readFile(join(cwd, "out"), "utf8")).toBe("keep me");
});

test("a link in the output folder is replaced, and the file it led to is left alone", async () => {
  const cwd = await folder({ "notes.html": "keep me" });
  await mkdir(join(cwd, "out"));
  await symlink("../notes.html", join(cwd, "out/index.html"));
  expect((await relay(args, { cwd, stdin: good })).code).toBe(0);
  expect(await readFile(join(cwd, "notes.html"), "utf8")).toBe("keep me");
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toContain('<img alt="Good"');
});

test("a document with nothing to photograph reports its findings without looking for a browser", async () => {
  const run = await relay([...args, "--png"], {
    stdin: bad,
    env: { CHROME_PATH: "/nowhere/chrome" },
  });
  expect(run.code).toBe(1);
  expect(run.stdout).toContain("E_SYNTAX");
  expect(run.stderr).toBe("");
});

test("sheet reports the phone width and the fences it left off the page", async () => {
  const stdin = `${good}\n~~~mermaid\nC4Context\n~~~\n`;
  const printed = await relay(args, { stdin });
  expect(printed).toEqual({
    code: 0,
    stderr: "",
    stdout:
      "stdin: 1 diagram, 2 parts, checked for a 1088 px column\n\n  good   2 parts   404 x 72   phone 224 x 72 of 328\n\nstdin:7 skipped C4Context. Relay doesn’t draw this type of diagram.\n\nout/index.html\n",
  });
});

test("an empty PNG request reports that an existing picture was left alone", async () => {
  const cwd = await folder();
  await mkdir(join(cwd, "out"));
  const png = join(cwd, "out/diagram.png");
  await writeFile(png, "old picture");
  const input = { cwd, stdin: "~~~mermaid\nflowchart LR\nA -->\n~~~" };
  const message = "No PNGs were written. Existing PNGs are unchanged.";
  const run = await relay([...args, "--png"], input);
  expect(run.code).toBe(1);
  expect(run.stdout).toContain(message);
  expect(run.stdout).toContain("E_SYNTAX");
  expect(await readFile(png, "utf8")).toBe("old picture");
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toContain("no diagrams to show");
  const json = await relay([...args, "--png", "--json"], input);
  expect(json.code).toBe(1);
  expect(JSON.parse(json.stdout)).toMatchObject({
    valid: true,
    pngRequested: true,
    passed: false,
    pictures: [],
    pngMessage: message,
  });
  const html = await relay([...args, "--json"], input);
  expect(html.code).toBe(0);
  expect(JSON.parse(html.stdout)).toMatchObject({
    passed: true,
    pngRequested: false,
    pictures: [],
  });
  expect(JSON.parse(html.stdout)).not.toHaveProperty("pngMessage");
});
