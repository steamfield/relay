/** Runs a preview through the real parser with a tiny bundled page. */
import { createHash } from "node:crypto";
import { expect, onTestFinished } from "vitest";
import { folder, relay } from "./cli";

/** Computes the revision independently from the file bytes. */
export const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** Starts a preview and waits for its printed address. */
export async function start(cwd: string, paths = ["a.md"], flags = ["--no-open"]) {
  const previewPage = await folder({ "index.html": "Preview", "app.js": "ready" });
  const controller = new AbortController();
  const printed = Promise.withResolvers<string>();
  const opened: string[] = [];
  const done = relay(["preview", ...paths, ...flags], {
    cwd,
    previewPage,
    signal: controller.signal,
    printed: printed.resolve,
    openUrl: async (url) => {
      opened.push(url);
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
  const url = new URL(flags.includes("--json") ? JSON.parse(line).url : line.trim());
  expect(url.href).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#preview\/[\w-]{43}$/);
  const headers = { authorization: `Bearer ${url.hash.slice(9)}` };
  const get = (path: string) => fetch(url.origin + path, { headers });
  const put = (body: string | Buffer, id = "1") =>
    fetch(`${url.origin}/api/files/${id}`, { method: "PUT", headers, body });
  return { url, headers, get, put, opened, line, done, controller, previewPage };
}
