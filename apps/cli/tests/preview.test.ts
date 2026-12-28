/** Checks preview access, writes and disk events over real loopback connections. */
import {
  chmod,
  readFile,
  readlink,
  rename,
  stat,
  symlink,
  unlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { request } from "node:http";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { refusal } from "../src/preview/access";
import { folder } from "./helpers/cli";
import { changes, hash, start } from "./helpers/preview";

const original = "first";
const body = (markdown: string, base = hash(original)) => JSON.stringify({ base, markdown });
const setup = async () => {
  const cwd = await folder({ "a.md": original });
  return { ...(await start(cwd)), file: join(cwd, "a.md") };
};

test("serves only bundled assets without credentials", async () => {
  const { url } = await setup();
  const page = await fetch(url);
  expect(await page.text()).toBe("<html>Preview</html>");
  expect(Object.fromEntries(page.headers)).toMatchObject({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy":
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  expect((await fetch(new URL("/app.js", url))).headers.get("content-type")).toContain(
    "javascript",
  );
  expect((await fetch(new URL("/a.md", url))).status).toBe(404);
});

test.each(["press", "switchboard"])(
  "preview gives its page the theme %s when asked",
  async (theme) => {
    const cwd = await folder({ "a.md": original });
    const { url } = await start(cwd, ["a.md"], ["--no-open", "--theme", theme]);
    expect(await (await fetch(url)).text()).toBe(`<html data-theme="${theme}">Preview</html>`);
  },
);

test("preview leaves the theme to its page when none is given", async () => {
  const cwd = await folder({ "a.md": original });
  const { url } = await start(cwd, ["a.md"], ["--no-open"]);
  expect(await (await fetch(url)).text()).toBe("<html>Preview</html>");
});

function raw(url: URL, path: string, headers: Record<string, string>, method: string) {
  return new Promise<{ status: number | undefined; text: string }>((resolve, reject) => {
    const req = request(url, { path, headers, method, agent: false }, (res) => {
      let text = "";
      res.on("data", (chunk) => {
        text += chunk;
      });
      res.on("end", () => resolve({ status: res.statusCode, text }));
    });
    req.on("error", reject);
    req.end(method === "PUT" ? body("bad") : undefined);
  });
}

test("accepts localhost with a matching origin", async () => {
  const { url, headers } = await setup();
  const host = `localhost:${url.port}`;
  const reply = await raw(url, "/api/files", { ...headers, host, origin: `http://${host}` }, "GET");
  expect(reply.status).toBe(200);
  expect(JSON.parse(reply.text)).toEqual({ files: [{ id: "1", name: "a.md" }] });
});

test.each(["Host", "Origin", "missing", "prefix", "wrong", "long"])(
  "rejects %s for reading and writing",
  async (kind) => {
    const { file, headers, url } = await setup();
    const auth: Record<string, string> = { ...headers };
    if (kind === "Host") auth.host = "outside.test";
    if (kind === "Origin") auth.origin = "https://outside.test";
    if (kind === "missing") delete auth.authorization;
    if (kind === "prefix") auth.authorization = headers.authorization.slice(0, -1);
    if (kind === "long") auth.authorization = `${headers.authorization}x`;
    if (kind === "wrong") auth.authorization = `Bearer ${"x".repeat(43)}`;
    for (const method of ["GET", "PUT"]) {
      const reply = await raw(url, "/api/files/1", auth, method);
      expect(reply.status).toBe(["Host", "Origin"].includes(kind) ? 403 : 401);
      expect(JSON.parse(reply.text)).toEqual({
        error: { message: expect.any(String), repair: expect.any(String) },
      });
    }
    expect(await readFile(file, "utf8")).toBe(original);
  },
);

test("rejects unknown IDs, traversal and unsupported methods", async () => {
  const { url, headers, file } = await setup();
  for (const path of ["/api/files/2", "/api/files/../1", "/../a.md"]) {
    expect((await raw(url, path, headers, "PUT")).status).toBeGreaterThanOrEqual(400);
    expect((await raw(url, path, headers, "GET")).status).toBe(404);
  }
  expect((await raw(url, "/api/files/1", headers, "DELETE")).status).toBe(400);
  expect(await readFile(file, "utf8")).toBe(original);
});

test.each([
  "not json",
  JSON.stringify({ base: hash(original), markdown: "text", extra: 1 }),
  body("\ud800"),
  body("text", "bad"),
  Buffer.of(255),
])("refuses malformed save %#", async (invalid) => {
  const { put, file } = await setup();
  expect((await put(invalid)).status).toBe(400);
  expect(await readFile(file, "utf8")).toBe(original);
});

test("rejects a chunked upload before the final chunk", async () => {
  const { url, headers } = await setup();
  const req = request(url, { path: "/api/files/1", method: "PUT", headers, agent: false });
  onTestFinished(() => {
    req.destroy();
  });
  const reply = new Promise<number | undefined>((resolve, reject) => {
    req.on("response", (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", reject);
  });
  req.write(Buffer.alloc(2 * 1024 * 1024 + 1));
  expect(await reply).toBe(413);
});

test("preserves the link, mode, BOM and CRLF", async () => {
  const text = "\uFEFFfirst\r\n";
  const cwd = await folder({ "target.md": text });
  const file = join(cwd, "target.md");
  const link = join(cwd, "a.md");
  await symlink(file, link);
  await chmod(file, 0o640);
  const { get, put } = await start(cwd);
  expect(await (await get("/api/files/1")).json()).toEqual({
    id: "1",
    name: "a.md",
    markdown: text,
    revision: hash(text),
  });
  expect(await (await put(body("new\n", hash(text)))).json()).toEqual({
    revision: hash("\uFEFFnew\r\n"),
  });
  expect(await readlink(link)).toBe(file);
  expect(await readFile(file, "utf8")).toBe("\uFEFFnew\r\n");
  expect((await stat(file)).mode & 0o777).toBe(0o640);
});

test("refuses a swapped link even with the right base", async () => {
  const cwd = await folder({ one: original, two: "secret" });
  const link = join(cwd, "a.md");
  await symlink("one", link);
  const { get, put } = await start(cwd);
  await unlink(link);
  await symlink("two", link);
  expect((await get("/api/files/1")).status).toBe(404);
  expect((await put(body("bad", hash("secret")))).status).toBe(404);
  expect(await readFile(join(cwd, "two"), "utf8")).toBe("secret");
  expect(await readFile(join(cwd, "one"), "utf8")).toBe(original);
});

test("a stale base returns the external edit", async () => {
  const { put, file } = await setup();
  await writeFile(file, "disk");
  const reply = await put(body("mine"));
  expect(reply.status).toBe(409);
  expect(await reply.json()).toEqual({ markdown: "disk", revision: hash("disk") });
  expect(await readFile(file, "utf8")).toBe("disk");
});

test("only one concurrent save wins", async () => {
  const { put, file } = await setup();
  const replies = await Promise.all([put(body("a")), put(body("b"))]);
  expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
  const markdown = await readFile(file, "utf8");
  expect(["a", "b"]).toContain(markdown);
  expect(await replies.find((r) => r.status === 409)?.json()).toEqual({
    markdown,
    revision: hash(markdown),
  });
});

test("a save reaches every open page once", async () => {
  const { get, put } = await setup();
  const pages = [await changes(get), await changes(get)];
  expect((await put(body("mine"))).status).toBe(200);
  for (const next of pages) expect(await next()).toEqual({ id: "1", revision: hash("mine") });

  expect((await put(body("again", hash("mine")))).status).toBe(200);
  for (const next of pages) expect(await next()).toEqual({ id: "1", revision: hash("again") });
});

test.each([
  ["127.0.0.1", 80, undefined],
  ["localhost:80", 80, undefined],
  ["127.0.0.1", 8080, 403],
  ["outside.test", 80, 403],
])("a page at %s on port %i gets %s", (host, port, status) => {
  expect(refusal({ host, origin: `http://${host}` }, port, "token", false)).toBe(status);
});

test("follows replacements and recovery after deletion without reporting touches", async () => {
  const cwd = await folder({ "a.md": original, "b.md": original });
  const file = join(cwd, "a.md");
  const { get, put } = await start(cwd, ["a.md", "b.md"]);
  const dropped = await get("/api/changes");
  await dropped.body?.cancel();
  const next = await changes(get);
  expect((await put(body("mine"))).status).toBe(200);
  expect(await next()).toEqual({ id: "1", revision: hash("mine") });
  await utimes(file, new Date(), new Date());
  // Wait for the other file's deletion to give the touch time to reach the watcher.
  await unlink(join(cwd, "b.md"));
  expect(await next()).toMatchObject({ id: "2", unavailable: expect.any(Object) });
  const replacement = `${file}.new`;
  await writeFile(replacement, "editor");
  await rename(replacement, file);
  expect(await next()).toEqual({ id: "1", revision: hash("editor") });
  const startTime = performance.now();
  await unlink(file);
  expect(await next()).toEqual({
    id: "1",
    unavailable: { message: expect.any(String), repair: expect.any(String) },
  });
  expect(performance.now() - startTime).toBeGreaterThanOrEqual(500);
  expect((await put(body("bad"))).status).toBe(404);
  await expect(stat(file)).rejects.toMatchObject({ code: "ENOENT" });
  await writeFile(replacement, "editor");
  await rename(replacement, file);
  expect(await next()).toEqual({ id: "1", revision: hash("editor") });
});
