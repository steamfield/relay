/** The bundled MCP server on real pipes, including shutdown during a browser request. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { text } from "node:stream/consumers";
import { expect, onTestFinished, test } from "vitest";
import { folder } from "../tests/helpers/cli";

const bin = resolve(import.meta.dirname, "../../../dist/cli/relay.js");
const markdown = "~~~mermaid\nflowchart LR\nA --> B\n%%@relay 1\n~~~\n";

async function reply(lines: AsyncIterator<string>) {
  const line = await lines.next();
  if (line.done) throw new Error("Relay closed stdout before replying.");
  return JSON.parse(line.value);
}

async function startDrawing(cwd: string) {
  const tmp = join(cwd, "tmp");
  await mkdir(tmp);
  const chrome = join(cwd, "chrome");
  const child = spawn(process.execPath, [bin, "mcp"], {
    cwd,
    env: { TMPDIR: tmp, CHROME_PATH: chrome, RELAY_PLAYGROUND_URL: "https://relay.test/" },
  });
  const closed = once(child, "close");
  const stderr = text(child.stderr);
  onTestFinished(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed;
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  function send(message: object) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  }
  send({
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "relay-test", version: "0.0.0" },
    },
  });
  expect(await reply(lines)).toMatchObject({
    jsonrpc: "2.0",
    id: 1,
    result: { serverInfo: { name: "@steamfield/relay" } },
  });
  send({ method: "notifications/initialized" });
  send({ id: 2, method: "tools/call", params: { name: "draw_diagram", arguments: { markdown } } });
  return { child, closed, lines, send, stderr, chrome, tmp };
}

test("missing Chrome still gives findings and a link on protocol-only stdout, then EOF exits 0", async () => {
  const { child, closed, lines, stderr, chrome } = await startDrawing(await folder());
  const answer = await reply(lines);
  child.stdin.end();
  expect(await closed).toEqual([0, null]);
  expect((await lines.next()).done).toBe(true);
  const message = `document: 1 diagram, 2 parts, checked for a 1088 px column

  line 1   2 parts   404 x 72   phone 224 x 72 of 328

There is no picture. Relay found no browser to take pictures with. It looked for ${chrome}. Install Chrome or Edge, or set CHROME_PATH to where one is.

Open it in Playground. Anyone with this link can read the diagrams and the comments in them: https://relay.test/#playground/v1/`;
  expect(answer).toEqual({
    jsonrpc: "2.0",
    id: 2,
    result: {
      content: [{ type: "text", text: expect.stringContaining(message) }],
      structuredContent: expect.objectContaining({
        valid: true,
        parts: 2,
        findings: [],
        skipped: [],
        phoneWidth: 328,
        picture: { view: "diagram", line: 1, layout: "wide", drawn: false },
        link: expect.stringMatching(/\?fence=1&view=diagram$/),
      }),
    },
  });
  expect(
    (await stderr)
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line)),
  ).toEqual([{ tool: "draw_diagram", ms: expect.any(Number), outcome: "ok" }]);
});

// Report readiness only after receiving a browser command. Never send a reply.
const stalled = `#!${process.execPath}
const { appendFileSync, existsSync, renameSync, writeFileSync } = require("node:fs");
const { Socket } = require("node:net");
const parent = process.ppid;
const pipe = new Socket({ fd: 3 });
pipe.once("data", () => {
  appendFileSync("started", process.pid + "\\n");
  writeFileSync("pid", String(process.pid));
  renameSync("pid", "ready");
});
const deadline = Date.now() + 60000;
const guard = setInterval(() => {
  if (process.ppid !== parent || !existsSync("chrome") || Date.now() >= deadline) {
    clearInterval(guard);
    pipe.destroy();
  }
}, 1000);
`;

function alive(pid: number) {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

test.each([
  ["EOF", 0],
  ["SIGTERM", 130],
] as const)(
  "%s stops an unfinished picture and removes the browser and its profile",
  async (stop, code) => {
    const cwd = await folder();
    await writeFile(join(cwd, "chrome"), stalled, { mode: 0o755 });
    const { child, closed, tmp } = await startDrawing(cwd);
    const ready = join(cwd, "ready");
    await expect.poll(() => readdir(cwd), { timeout: 10000 }).toContain("ready");
    const pid = Number(await readFile(ready, "utf8"));
    expect(pid).toBeGreaterThan(1);
    onTestFinished(() => {
      if (alive(pid)) process.kill(pid, "SIGKILL");
    });
    expect(alive(pid)).toBe(true);
    expect(await readdir(tmp)).toHaveLength(1);
    if (stop === "EOF") child.stdin.end();
    else child.kill("SIGTERM");
    // A shutdown that waits out Chrome's 30-second capture timeout hasn't cancelled it.
    await expect.poll(() => child.exitCode, { timeout: 5000 }).toBe(code);
    expect(await closed).toEqual([code, null]);
    expect(alive(pid)).toBe(false);
    expect(await readdir(tmp)).toEqual([]);
  },
);

test("a second picture waits for the first, and cancelling the first ends its browser", async () => {
  const cwd = await folder();
  await writeFile(join(cwd, "chrome"), stalled, { mode: 0o755 });
  const { child, closed, send } = await startDrawing(cwd);
  const started = async () => {
    const lines = await readFile(join(cwd, "started"), "utf8").catch(() => "");
    return lines.split("\n").filter(Boolean).map(Number);
  };
  await expect.poll(started, { timeout: 10000 }).toHaveLength(1);
  const [first = 0] = await started();
  send({ id: 3, method: "tools/call", params: { name: "draw_diagram", arguments: { markdown } } });
  send({ id: 4, method: "tools/call", params: { name: "check_diagram", arguments: { markdown } } });
  // The second drawing is ready for a browser well before this. It must not have one.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(await started()).toEqual([first]);
  send({ method: "notifications/cancelled", params: { requestId: 2 } });
  await expect.poll(started, { timeout: 10000 }).toHaveLength(2);
  expect(alive(first)).toBe(false);
  child.stdin.end();
  expect(await closed).toEqual([0, null]);
  for (const pid of await started()) expect(alive(pid)).toBe(false);
});

test("an app that stops reading stdout ends the server quietly", async () => {
  const { child, closed, lines, send, stderr } = await startDrawing(await folder());
  await reply(lines);
  child.stdout.destroy();
  send({ id: 3, method: "tools/call", params: { name: "read_guide", arguments: {} } });
  expect(await closed).toEqual([0, null]);
  for (const line of (await stderr).trimEnd().split("\n"))
    expect(() => JSON.parse(line)).not.toThrow();
});

test("mcp --json is refused before the protocol starts", async () => {
  const child = spawn(process.execPath, [bin, "mcp", "--json"]);
  const [stdout, [code]] = await Promise.all([text(child.stdout), once(child, "close")]);
  expect(code).toBe(2);
  expect(JSON.parse(stdout)).toMatchObject({ ok: false, error: { code: "Usage" } });
});

test("many replies to an app that reads slowly leave only records in the log", async () => {
  const { child, closed, lines, send, stderr } = await startDrawing(await folder());
  await reply(lines);
  child.stdout.pause();
  const calls = Array.from({ length: 35 }, (_, index) => index + 3);
  for (const id of calls)
    send({ id, method: "tools/call", params: { name: "read_guide", arguments: {} } });
  await new Promise((resolve) => setTimeout(resolve, 500));
  child.stdout.resume();
  const answered = [];
  for (const _ of calls) answered.push((await reply(lines)).id);
  expect(answered.sort((a, b) => a - b)).toEqual(calls);
  child.stdin.end();
  await closed;
  const records = (await stderr).trimEnd().split("\n");
  expect(records.map((line) => JSON.parse(line).tool)).toHaveLength(36);
});
