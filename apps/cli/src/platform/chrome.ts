/** Takes pictures with a browser, over a pipe, so no port is open. Plain promises, no Effect. */

import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";

/** One picture to take: a page and the size of the drawing on it. */
export interface Shot {
  name: string;
  html: string;
  width: number;
  height: number;
}
export interface CaptureOptions {
  /** The limit for each picture. 30 seconds by default. */
  timeoutMs?: number;
  signal?: AbortSignal;
}
type Reason = "exited" | "timeout" | "protocol";

/** The browser stopped before every picture was taken. */
export class CaptureError extends Error {
  /** The picture it was taking. */
  readonly view: string;
  readonly saved: number;
  readonly reason: Reason;
  constructor(view: string, saved: number, reason: Reason, options?: ErrorOptions) {
    super(`The browser stopped at ${view}: ${reason}.`, options);
    this.view = view;
    this.saved = saved;
    this.reason = reason;
  }
}

/** Why the browser can't answer any more. */
class Ended extends Error {
  readonly reason: Reason;
  constructor(reason: Reason, detail: string) {
    super(detail);
    this.reason = reason;
  }
}

type Reply = Record<string, unknown>;
interface Waiting {
  resolve: (reply: Reply) => void;
  reject: (error: unknown) => void;
}

/** Splits a stream into the messages that a zero byte ends. */
function readMessages(stream: Readable, onMessage: (text: string) => void) {
  let parts: Buffer[] = [];
  stream.on("data", (chunk: Buffer) => {
    let start = 0;
    for (let end = chunk.indexOf(0); end >= 0; end = chunk.indexOf(0, start)) {
      parts.push(chunk.subarray(start, end));
      onMessage(Buffer.concat(parts).toString("utf8"));
      parts = [];
      start = end + 1;
    }
    parts.push(chunk.subarray(start));
  });
}

/** One running browser. Once it has ended, every request fails with the reason. */
class Browser {
  private readonly process: ChildProcess;
  private readonly waiting = new Map<number, Waiting>();
  private readonly closed: Promise<void>;
  private ended: unknown;
  private lastId = 0;

  constructor(path: string, profile: string) {
    this.process = spawn(
      path,
      [
        "--headless=new",
        "--remote-debugging-pipe",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--hide-scrollbars",
        `--user-data-dir=${profile}`,
      ],
      // Its own group, so stopping it also stops the processes it started.
      {
        stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      },
    );
    this.closed = new Promise((resolve) => {
      this.process.once("error", (error) => {
        this.end(new Ended("exited", error.message));
        if (this.process.pid === undefined) resolve();
      });
      this.process.once("exit", (code, signal) => {
        this.end(new Ended("exited", `It quit with ${signal ?? code}.`));
        resolve();
      });
    });
    // The exit says why. These would only repeat that the pipe is gone.
    for (const stream of this.process.stdio.slice(3)) stream?.on("error", () => {});
    readMessages(this.process.stdio[4] as Readable, (text) => this.receive(text));
  }

  /** Fails everything that's waiting, and everything asked for later. The first reason stays. */
  end(reason: unknown) {
    this.ended ??= reason;
    for (const { reject } of this.waiting.values()) reject(this.ended);
    this.waiting.clear();
  }

  private receive(text: string) {
    let message: { id?: number; result?: Reply; error?: { message: string } };
    try {
      message = JSON.parse(text);
      if (message === null) throw new Error("Expected an object.");
    } catch {
      this.end(new Ended("protocol", "It sent something that isn't a message."));
      return;
    }
    const { id = 0, result = {}, error } = message;
    const request = this.waiting.get(id);
    if (!request) return;
    this.waiting.delete(id);
    if (error) request.reject(new Ended("protocol", error.message));
    else request.resolve(result);
  }

  send(method: string, params: Reply = {}, sessionId?: string): Promise<Reply> {
    if (this.ended) return Promise.reject(this.ended);
    const id = ++this.lastId;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      const message = JSON.stringify({ id, method, params, sessionId });
      (this.process.stdio[3] as Writable).write(`${message}\0`);
    });
  }

  async stop() {
    this.end(new Ended("exited", "It was stopped."));
    const { pid } = this.process;
    try {
      if (pid !== undefined) process.kill(process.platform === "win32" ? pid : -pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
    await this.closed;
  }
}

/** Opens an empty page and returns the function that photographs a shot on it. */
async function openPage(browser: Browser) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const attached = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method: string, params?: Reply) =>
    browser.send(method, params, attached.sessionId as string);
  const tree = (await page("Page.getFrameTree")) as { frameTree: { frame: { id: string } } };
  const frameId = tree.frameTree.frame.id;
  return async ({ html, width, height }: Shot): Promise<Uint8Array> => {
    const size = { width, height, deviceScaleFactor: 1, mobile: false };
    await page("Emulation.setDeviceMetricsOverride", size);
    await page("Page.setDocumentContent", { frameId, html });
    const { data } = await page("Page.captureScreenshot", { format: "png" });
    return Buffer.from(data as string, "base64");
  };
}

async function takeAll(
  browser: Browser,
  shots: Shot[],
  onShot: (name: string, png: Uint8Array) => Promise<void>,
  timeoutMs: number,
) {
  let photograph: ((shot: Shot) => Promise<Uint8Array>) | undefined;
  for (const [saved, shot] of shots.entries()) {
    const tooLong = new Ended("timeout", `It took longer than ${timeoutMs} ms.`);
    const timer = setTimeout(() => browser.end(tooLong), timeoutMs);
    let png: Uint8Array;
    try {
      photograph ??= await openPage(browser);
      png = await photograph(shot);
    } catch (cause) {
      if (!(cause instanceof Ended)) throw cause;
      throw new CaptureError(shot.name, saved, cause.reason, { cause });
    } finally {
      clearTimeout(timer);
    }
    await onShot(shot.name, png);
  }
}

/**
 * Takes each picture in turn and hands it over as a PNG. Leaves no process or folder behind.
 *
 * @throws {CaptureError} When the browser quits, hangs or refuses. An error from `onShot` and the
 * signal's own reason are thrown as they are.
 */
export async function capture(
  path: string,
  shots: Shot[],
  onShot: (name: string, png: Uint8Array) => Promise<void>,
  { timeoutMs = 30_000, signal }: CaptureOptions = {},
): Promise<void> {
  signal?.throwIfAborted();
  if (!shots.length) return;
  const profile = await mkdtemp(join(tmpdir(), "relay-browser-"));
  try {
    const browser = new Browser(path, profile);
    const abort = () => browser.end(signal?.reason);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    try {
      await takeAll(browser, shots, onShot, timeoutMs);
    } finally {
      signal?.removeEventListener("abort", abort);
      await browser.stop();
    }
  } finally {
    // A browser that was just stopped can still be writing here for a moment.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
