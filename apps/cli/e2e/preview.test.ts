/** Verifies the bundled command's signal handling with an open change stream. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { text } from "node:stream/consumers";
import { expect, onTestFinished, test } from "vitest";
import { folder } from "../tests/helpers/cli";

test("Ctrl-C closes the stream and exits successfully with one address", async () => {
  const cwd = await folder({ "a.md": "hello", "package.json": '{"type":"module"}' });
  await cp(resolve(import.meta.dirname, "../../../dist/cli"), join(cwd, "cli"), {
    recursive: true,
  });
  await mkdir(join(cwd, "preview"));
  await writeFile(join(cwd, "preview/index.html"), "local");
  const child = spawn(
    process.execPath,
    ["cli/relay.js", "preview", "a.md", "--json", "--no-open"],
    { cwd },
  );
  const closed = once(child, "close");
  onTestFinished(async () => {
    if (child.exitCode === null) child.kill("SIGKILL");
    await closed;
  });
  const errors = text(child.stderr);
  const [chunk] = await Promise.race([
    once(child.stdout, "data"),
    closed.then(async () => {
      throw new Error(await errors);
    }),
  ]);
  const rest = text(child.stdout);
  const url = new URL(JSON.parse(String(chunk)).url);
  const stream = await fetch(new URL("/api/changes", url), {
    headers: { authorization: `Bearer ${url.hash.slice(9)}` },
  });
  expect(stream.status).toBe(200);
  child.kill("SIGINT");
  expect(await closed).toEqual([0, null]);
  expect(await rest).toBe("");
  expect(await errors).toBe("");
  await expect(fetch(url)).rejects.toThrow();
});
