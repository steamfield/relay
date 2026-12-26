/** Exercises live change notifications and the last comparison before saving. */
import { mkdir, readdir, readFile, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { folder } from "./helpers/cli";
import { changes, hash, start } from "./helpers/preview";

test("an idle stream sends heartbeats", async () => {
  const cwd = await folder({ "a.md": "first" });
  const { get } = await start(cwd, ["a.md"], ["--no-open"], { heartbeatMs: 25 });
  const next = await changes(get);
  expect(await next()).toEqual({ alive: true });
  expect(await next()).toEqual({ alive: true });
}, 5000);

test("follows edits after a folder disappears and returns", async () => {
  const cwd = await folder();
  const dir = join(cwd, "docs");
  const file = join(dir, "a.md");
  await mkdir(dir);
  await writeFile(file, "first");
  const { get } = await start(cwd, ["docs/a.md"]);
  const next = await changes(get);
  await rm(dir, { recursive: true });
  expect(await next()).toMatchObject({ id: "1", unavailable: expect.any(Object) });
  await mkdir(dir);
  await writeFile(file, "back");
  expect(await next()).toEqual({ id: "1", revision: hash("back") });
  await writeFile(join(cwd, "next"), "again");
  await rename(join(cwd, "next"), file);
  expect(await next()).toEqual({ id: "1", revision: hash("again") });
});

test("a save notifies the other name for the same file", async () => {
  const cwd = await folder({ "a.md": "first" });
  await symlink("a.md", join(cwd, "b.md"));
  const { get, put } = await start(cwd, ["a.md", "b.md"]);
  const next = await changes(get);
  expect((await put(JSON.stringify({ base: hash("first"), markdown: "second" }))).status).toBe(200);
  const heard = [await next(), await next()].sort((a, b) => a.id.localeCompare(b.id));
  expect(heard).toEqual(["1", "2"].map((id) => ({ id, revision: hash("second") })));
});

test("an edit after the temporary write wins before the move", async () => {
  const cwd = await folder({ "a.md": "first" });
  const file = join(cwd, "a.md");
  const { put } = await start(cwd, ["a.md"], ["--no-open"], {
    afterWrite: () => writeFile(file, "other editor"),
  });
  const reply = await put(JSON.stringify({ base: hash("first"), markdown: "mine" }));
  expect(reply.status).toBe(409);
  expect(await reply.json()).toEqual({ markdown: "other editor", revision: hash("other editor") });
  expect(await readFile(file, "utf8")).toBe("other editor");
  expect(await readdir(cwd)).toEqual(["a.md"]);
});

test("a save changing only line endings leaves the original file in place", async () => {
  const original = "one\ntwo\r\nthree\n";
  const cwd = await folder({ "a.md": original });
  const file = join(cwd, "a.md");
  const before = await stat(file);
  const { put } = await start(cwd);
  const reply = await put(JSON.stringify({ base: hash(original), markdown: "one\ntwo\nthree\n" }));
  expect(await reply.json()).toEqual({ revision: hash(original) });
  expect(await readFile(file, "utf8")).toBe(original);
  expect((await stat(file)).ino).toBe(before.ino);
});

test.each([
  ["one\ntwo\nnew\nfour\nfive\n", "one\ntwo\r\nnew\nfour\nfive\r\n"],
  ["one\ntwo\nnew\nline\nfour\nfive\n", "one\ntwo\r\nnew\nline\nfour\nfive\r\n"],
])(
  "only edited lines use the most common ending in a mixed file %#",
  async (markdown, expected) => {
    const original = "one\ntwo\r\nthree\r\nfour\nfive\r\nsix\nseven\n";
    const cwd = await folder({ "a.md": original });
    const { put } = await start(cwd);
    const reply = await put(
      JSON.stringify({ base: hash(original), markdown: `${markdown}six\nseven\n` }),
    );
    expect(reply.status).toBe(200);
    expect(await readFile(join(cwd, "a.md"), "utf8")).toBe(`${expected}six\nseven\n`);
  },
);
