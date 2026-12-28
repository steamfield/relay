/**
 * What the Worker serves, through `wrangler dev`, Cloudflare's runtime on this machine. It reads
 * `wrangler.jsonc`, `_headers` and `_redirects` the way a deploy does and needs no account. Run it after a build.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";

const app = resolve(import.meta.dirname, "..");
const state = mkdtempSync(join(tmpdir(), "relay-worker-"));
let base = "";
let worker;
let printed = "";

async function freePort() {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  return port;
}

const get = (path) => fetch(new URL(path, base), { redirect: "manual" });

before(async () => {
  const port = String(await freePort());
  base = `http://127.0.0.1:${port}`;
  const address = ["--ip", "127.0.0.1", "--port", port, "--inspector-port", "0"];
  const command = ["node_modules/wrangler/bin/wrangler.js", "dev", ...address];
  worker = spawn(process.execPath, [...command, "--persist-to", state], {
    cwd: app,
    // Its own group, because wrangler starts the runtime as a child.
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", BROWSER: "none" },
  });
  for (const stream of [worker.stdout, worker.stderr])
    stream.on("data", (text) => {
      printed = (printed + text).slice(-8_000);
    });
  const deadline = Date.now() + 60_000;
  while (true) {
    if (worker.exitCode !== null) assert.fail(`wrangler dev stopped:\n${printed}`);
    const answered = await get("/").catch(() => null);
    if (answered?.ok) return;
    if (Date.now() > deadline) assert.fail(`wrangler dev never answered:\n${printed}`);
    await new Promise((done) => setTimeout(done, 200));
  }
});

after(async () => {
  if (worker?.exitCode === null) {
    const closed = once(worker, "close");
    process.kill(-worker.pid, "SIGTERM");
    const force = setTimeout(() => process.kill(-worker.pid, "SIGKILL"), 5_000);
    await closed;
    clearTimeout(force);
  }
  rmSync(state, { recursive: true, force: true });
});

test("a page is checked for changes and can't be framed", async () => {
  const { status, headers } = await get("/");
  assert.equal(status, 200);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.match(headers.get("cache-control"), /max-age=0/);
});

test("a page runs only this site's scripts, so Cloudflare can't add its analytics", async () => {
  for (const path of ["/", "/docs/", "/privacy/", "/no-such-page/"]) {
    const policy = (await get(path)).headers.get("content-security-policy");
    assert.equal(
      policy,
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; font-src 'self'",
      path,
    );
  }
});

test("a file with a hash in its name is kept for a day, and so is a missing one", async () => {
  const styles = readdirSync(join(app, "dist/_astro")).find((name) => name.endsWith(".css"));
  const { status, headers } = await get(`/_astro/${styles}`);
  assert.equal(status, 200);
  assert.equal(headers.get("cache-control"), "public, max-age=86400");
  const gone = await get("/_astro/gone.abc123.js");
  assert.equal(gone.status, 404);
  assert.equal(gone.headers.get("cache-control"), "public, max-age=86400");
});

test("Playground and its files carry the policy that keeps a diagram in the browser", async () => {
  const server = readFileSync(join(app, "../../scripts/web/server.mjs"), "utf8");
  // The local server, which Playground's own tests run on, has the policy in one string.
  const [, tested] = /"(default-src [^"]+)"/.exec(server);
  for (const path of ["/playground/", "/playground/app.js"]) {
    const { status, headers } = await get(path);
    assert.equal(status, 200, path);
    assert.equal(headers.get("content-security-policy"), tested, path);
    assert.equal(headers.get("referrer-policy"), "no-referrer", path);
    assert.equal(headers.get("x-content-type-options"), "nosniff", path);
  }
});

test("an address without its slash leads to the one with it, and an unknown one to the 404 page", async () => {
  const short = await get("/playground");
  assert.equal(short.status, 307);
  assert.equal(short.headers.get("location"), "/playground/");
  const missing = await get("/no-such-page/");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /<title>[^<]*Relay/);
});

test("the docs have one address each, their Markdown beside them, and a place in the sitemap", async () => {
  const short = await get("/docs");
  assert.equal(short.headers.get("location"), "/docs/");
  const page = await get("/docs/getting-started/");
  assert.equal(page.status, 200);
  const markdown = await get("/docs/getting-started.md");
  assert.match(markdown.headers.get("content-type"), /^text\/markdown/);
  assert.match(await markdown.text(), /^# Get started\n/);
  assert.match(await (await get("/llms.txt")).text(), /^# Relay\n/);
  const alias = await get("/sitemap.xml");
  assert.equal(alias.status, 301);
  assert.equal(alias.headers.get("location"), "/sitemap-index.xml");
  assert.match(await (await get("/sitemap-0.xml")).text(), /relay\.steamfield\.io\/docs\/render\//);
});
