/** Runs a preview through the real parser with a tiny bundled page. */

import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { expect, onTestFinished } from "vitest";
import { folder, type RunOptions, relay } from "./cli";

/** Computes the revision independently from the file bytes. */
export const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** Starts a preview and waits for its printed address. */
export async function start(
  cwd: string,
  paths = ["a.md"],
  flags = ["--no-open"],
  options: RunOptions = {},
) {
  const previewPage = await folder({ "index.html": "<html>Preview</html>", "app.js": "ready" });
  const controller = new AbortController();
  const printed = Promise.withResolvers<string>();
  const opened: string[] = [];
  const opening = Promise.withResolvers<void>();
  const done = relay(["preview", ...paths, ...flags], {
    ...options,
    cwd,
    previewPage,
    signal: controller.signal,
    printed: printed.resolve,
    openUrl: async (url) => {
      opened.push(url);
      opening.resolve();
      await options.openUrl?.(url);
    },
  });
  onTestFinished(async () => {
    controller.abort();
    await done;
  });
  const line = await Promise.race([
    printed.promise,
    done.then((status) => {
      throw new Error(JSON.stringify(status));
    }),
  ]);
  if (!flags.includes("--no-open")) await opening.promise;
  const url = new URL(flags.includes("--json") ? JSON.parse(line).url : line.trim());
  expect(url.href).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#preview\/[\w-]{43}$/);
  const headers = { authorization: `Bearer ${url.hash.slice(9)}` };
  const get = (path: string) => fetch(url.origin + path, { headers });
  const put = (body: string | Buffer, id = "1") =>
    fetch(`${url.origin}/api/files/${id}`, { method: "PUT", headers, body });
  return { url, headers, get, put, opened, line, done, controller, previewPage };
}

/** Reads complete JSON lines until the test closes its connection. */
export async function changes(get: (path: string) => Promise<Response>) {
  const stream = await get("/api/changes");
  if (!stream.body) throw new Error("Missing stream");
  const reader = Readable.fromWeb(stream.body);
  const lines = createInterface({ input: reader });
  onTestFinished(() => {
    lines.close();
    reader.destroy();
  });
  const events = lines[Symbol.asyncIterator]();
  return async () => JSON.parse((await events.next()).value ?? "");
}
