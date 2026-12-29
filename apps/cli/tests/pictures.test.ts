/** The same pie as a report, a PNG, a Playground link and a view inside a renamed part. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { decodeLink } from "@steamfield/relay/link";
import { expect, onTestFinished, test } from "vitest";
import { createServer } from "../src/mcp/server";
import { findBrowser } from "../src/platform/browser";
import { capture, type Shot } from "../src/platform/chrome";
import { folder, relay } from "./helpers/cli";

const pie =
  '```mermaid\npie showData\n"Late parcel" : 42\n"Other" : 58\n%%@relay 1\n%%@view calls\n```\n';
const shop = (id: string) =>
  "```mermaid\nflowchart LR\nstore --> " +
  id +
  '[Support]\n%%@relay 1\n%%@view shop "Shop"\n```\n' +
  pie.replace("%%@view calls", `%%@view shop.${id}`);

test("check names the pie and counts only the shop's two parts", async () => {
  const run = await relay(["check", "-", "--strict"], { stdin: shop("support") });
  expect(run).toMatchObject({ code: 0, stderr: "" });
  expect(run.stdout).toMatch(/^stdin: 2 diagrams, 2 parts, checked for a 1088 px column\n/);
  expect(run.stdout).toMatch(
    /^\s*shop\.support\s+Pie chart\s+\d+ x \d+\s+phone \d+ x \d+ of 328$/m,
  );
});

test("the pie on the sheet has a PNG at its reported size", async () => {
  const cwd = await folder();
  const env = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    CHROME_PATH: process.env.CHROME_PATH ?? "",
  };
  const run = await relay(["sheet", "-", "--out", "out", "--png", "--json"], {
    cwd,
    env,
    stdin: pie,
  });
  expect(run.code, run.stdout).toBe(0);
  expect(run.stderr).toBe("");
  const png = await readFile(join(cwd, "out/calls.png"));
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(JSON.parse(run.stdout).pictures).toEqual([
    {
      name: "calls.png",
      file: "out/calls.png",
      width: png.readUInt32BE(16),
      height: png.readUInt32BE(20),
    },
  ]);
  const sheet = await readFile(join(cwd, "out/index.html"), "utf8");
  expect(sheet).toContain(encodeURIComponent(">Late parcel<"));
  expect(sheet).toContain(encodeURIComponent(">42<"));
});

test("the page and the PNG show a theme in its own font, which isn’t installed", async () => {
  const cwd = await folder();
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
  const args = ["sheet", "-", "--out", "out", "--png", "--theme", "blocks"];
  // The name of another font in the diagram isn't a use of it.
  const stdin = pie.replace("Late parcel", "Relay Bitter");
  expect(stdin).not.toBe(pie);
  const run = await relay(args, { cwd, env, stdin });
  expect(run.code, run.stderr).toBe(0);
  const browser = await findBrowser(env, process.platform);
  if (typeof browser !== "string") throw new Error("This test needs Chrome.");
  const page = await readFile(join(cwd, "out/index.html"), "utf8");
  const drawing = decodeURIComponent(/src="data:image\/svg\+xml,([^"]*)"/.exec(page)?.[1] ?? "");
  const png = await readFile(join(cwd, "out/calls.png"));
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const shot = (name: string, svg: string): Shot => {
    const html = `<style>body{margin:0}svg{display:block}</style>${svg}`;
    return { name, width, height, html };
  };
  const taken: Record<string, Uint8Array> = {};
  await capture(
    browser,
    [shot("font", drawing), shot("system", drawing.replace(/<style>.*?<\/style>/, ""))],
    async (name, bytes) => {
      taken[name] = bytes;
    },
  );
  expect(png.equals(taken.font ?? png.subarray(1))).toBe(true);
  expect(png.equals(taken.system ?? png)).toBe(false);
});

test("the Playground link recovers the complete pie fence", async () => {
  const env = { RELAY_PLAYGROUND_URL: "https://relay.test/" };
  const run = await relay(["link", "-"], { env, stdin: pie });
  expect(run).toMatchObject({ code: 0, stderr: "" });
  expect(run.stdout).toMatch(/^https:\/\/relay\.test\/#playground\/v1\/[\w-]+\n$/);
  expect(await decodeLink(new URL(run.stdout.trim()).hash)).toEqual({ ok: true, value: pie });
});

test("draw_diagram returns the pie image and a link to the public Playground", async () => {
  const shots: Shot[] = [];
  const server = createServer({
    version: "0.0.0",
    playgroundUrl: undefined,
    guide: async () => "",
    log: () => {},
    paint: async (shot) => {
      shots.push(shot);
      return Uint8Array.of(137, 80, 78, 71);
    },
  });
  const client = new Client({ name: "relay-test", version: "0.0.0" });
  const [app, tools] = InMemoryTransport.createLinkedPair();
  onTestFinished(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(tools);
  await client.connect(app);
  const answer = await client.callTool({
    name: "draw_diagram",
    arguments: { markdown: pie, view: "calls" },
  });
  expect(answer.content).toEqual([
    { type: "image", mimeType: "image/png", data: "iVBORw==" },
    { type: "text", text: expect.stringContaining("Pie chart") },
  ]);
  const text = (answer.content as { text?: string }[])[1]?.text ?? "";
  const link = /https:\/\/relay\.steamfield\.io\/playground\/(#\S+)/.exec(text)?.[1] ?? "";
  expect(await decodeLink(link)).toEqual({ ok: true, value: pie });
  expect(answer.structuredContent).toMatchObject({
    valid: true,
    parts: 0,
    findings: [],
    diagrams: [[{ path: "calls", type: "picture", picture: "pie", parts: 0 }]],
  });
  expect(shots).toMatchObject([
    { name: "calls.png", html: expect.stringMatching(/>Late parcel<[\s\S]*>42</) },
  ]);
});

test("renaming Support moves the pie's path and leaves the slices alone", async () => {
  expect(await relay(["rename", "-", "shop.support", "help"], { stdin: shop("support") })).toEqual({
    code: 0,
    stdout: shop("help"),
    stderr: "Renamed shop.support to help in 2 places.\n",
  });
});
