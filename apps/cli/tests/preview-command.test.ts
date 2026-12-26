/** Exercises preview discovery, startup errors and address output. */
import { execFileSync } from "node:child_process";
import { unlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { folder, relay } from "./helpers/cli";
import { start } from "./helpers/preview";

const diagram = "```mermaid\nflowchart TD\nA-->B\n```";
test.each([
  [["a.md"], ["a.md"]],
  [
    ["b.md", "a.md"],
    ["a.md", "b.md"],
  ],
  [["."], ["a.md"]],
  [["*.md"], ["a.md"]],
])("opens %j with its selection", async (paths, names) => {
  const cwd = await folder({ "a.md": diagram, "b.md": "text" });
  const { url, opened, get, line } = await start(cwd, paths, []);
  expect(opened).toEqual([url.href]);
  expect(line).toBe(`${url.href}\n`);
  expect(await (await get("/api/files")).json()).toEqual({
    files: names.map((name, i) => ({ id: String(i + 1), name })),
  });
});
test("prints one JSON line without opening and refuses an occupied port", async () => {
  const cwd = await folder({ "a.md": "text" });
  const { opened, line, url, previewPage, controller, done } = await start(
    cwd,
    ["a.md"],
    ["--json", "--no-open"],
  );
  expect(opened).toEqual([]);
  expect(line).toBe(`${JSON.stringify({ ok: true, url: url.href })}\n`);
  const args = ["a.md", "--port", url.port];
  const busy = await relay(["preview", ...args, "--no-open"], { cwd, previewPage });
  expect(busy).toEqual({
    code: 2,
    stdout: "",
    stderr: expect.stringContaining(`port ${url.port}`),
  });
  controller.abort();
  expect((await done).stdout).toBe(line);
  expect((await start(cwd, args)).url.port).toBe(url.port);
});

test.each([
  [[], /paths/],
  [["-"], /stdin/],
  [["."], /No diagrams/],
  [["missing.md"], /missing.md/],
  [["pipe"], /regular/],
  [["bad.md"], /UTF-8/],
  [["a.md"], /preview page/],
  [["a.md", "--port", "65536"], /port/],
] as const)("rejects %j with a repair", async (paths, reason) => {
  const cwd = await folder({
    "a.md": "text",
    "bad.md": paths[0] === "bad.md" ? Buffer.of(255) : "text",
  });
  if (paths[0] === "pipe") execFileSync("mkfifo", [join(cwd, "pipe")]);
  const { code, stdout, stderr } = await relay(["preview", ...paths, "--json"], { cwd });
  expect({ code, stderr }).toEqual({ code: 2, stderr: "" });
  expect(JSON.parse(stdout)).toMatchObject({
    ok: false,
    error: { message: expect.any(String), repair: expect.stringMatching(/./) },
  });
  expect(stdout).toMatch(reason);
});
test("refuses over 200 files", async () => {
  const cwd = await folder(
    Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`${i}.md`, diagram])),
  );
  expect(await relay(["preview", "."], { cwd })).toMatchObject({
    code: 2,
    stderr: expect.stringContaining("200"),
  });
});

test("a foreground opener cannot delay the address or Ctrl-C", async () => {
  const cwd = await folder({ "a.md": "draft" });
  const { line, url, controller, done, opened } = await start(cwd, ["a.md"], [], {
    openUrl: () => new Promise(() => {}),
  });
  expect(opened).toEqual([url.href]);
  expect(line).toBe(`${url.href}\n`);
  controller.abort();
  expect(await done).toEqual({ code: 0, stdout: line, stderr: "" });
});
test("a failed opener prints the note without repeating the address", async () => {
  const cwd = await folder({ "a.md": "draft" });
  const note = Promise.withResolvers<string>();
  const { controller, done, line } = await start(cwd, ["a.md"], [], {
    openUrl: async () => {
      throw new Error("no browser");
    },
    logged: note.resolve,
  });
  expect(await note.promise).toContain("Open the printed address");
  controller.abort();
  expect(await done).toEqual({ code: 0, stdout: line, stderr: `${await note.promise}\n` });
});

test.each([".", "*.md"])(
  "counts listed files only and reports unreadable matches once for %s",
  async (path) => {
    const cwd = await folder({
      ...Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`note${i}.md`, "notes"])),
      "a.md": diagram,
      "bad.md": Buffer.of(255),
      "big.md": Buffer.alloc(2 * 1024 * 1024 + 1),
      "draft.md": "plain",
    });
    const { get, controller, done } = await start(cwd, [path, "draft.md", path]);
    expect(await (await get("/api/files")).json()).toEqual({
      files: [
        { id: "1", name: "a.md" },
        { id: "2", name: "draft.md" },
      ],
    });
    controller.abort();
    expect((await done).stderr).toBe(
      "Skipped bad.md. Expected UTF-8 text.\nSkipped big.md. Document exceeds 2 MiB.\n",
    );
  },
);
test("an explicitly named oversized file is fatal even when a glob matches it", async () => {
  const cwd = await folder({ "a.md": diagram, "big.md": Buffer.alloc(2 * 1024 * 1024 + 1) });
  expect(await relay(["preview", "*.md", "big.md"], { cwd })).toMatchObject({
    code: 2,
    stderr: expect.stringContaining("big.md"),
  });
});

test("skips a discovered file replaced by a pipe before reading it", async () => {
  const cwd = await folder({ "a.md": Buffer.of(255), "b.md": diagram, "c.md": diagram });
  const file = join(cwd, "b.md");
  const { get, controller, done } = await start(cwd, ["."], ["--no-open"], {
    logged: (line) => {
      if (!line.startsWith("Skipped a.md.")) return;
      unlinkSync(file);
      execFileSync("mkfifo", [file]);
    },
  });
  expect(await (await get("/api/files")).json()).toEqual({ files: [{ id: "1", name: "c.md" }] });
  controller.abort();
  expect((await done).stderr).toContain("Skipped b.md. Expected a regular file.");
});
