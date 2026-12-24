/** Browser discovery and the lifetime of a headless browser when a capture fails. */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { findBrowser } from "../src/platform/browser";
import { CaptureError, capture } from "../src/platform/chrome";
import { folder } from "./helpers/cli";

test("CHROME_PATH is the only candidate even if a working Chrome is on PATH", async () => {
  const bin = await folder({ "google-chrome": "", custom: "" });
  const custom = join(bin, "custom");
  await chmod(join(bin, "google-chrome"), 0o755);
  const env = { PATH: bin, CHROME_PATH: custom };
  expect(await findBrowser(env, "linux")).toEqual({ looked: [custom] });
  await chmod(custom, 0o755);
  expect(await findBrowser(env, "linux")).toBe(custom);
});

test("Linux prefers Chrome across PATH entries and skips directories and non-executables", async () => {
  const first = await folder({ chromium: "", "google-chrome-stable": "" });
  const second = await folder({ "google-chrome-stable": "", "microsoft-edge": "" });
  await mkdir(join(first, "google-chrome"));
  await chmod(join(first, "chromium"), 0o755);
  await chmod(join(second, "microsoft-edge"), 0o755);
  const stable = join(second, "google-chrome-stable");
  await chmod(stable, 0o755);
  expect(await findBrowser({ PATH: `${first}:${second}` }, "linux")).toBe(stable);
  expect(await findBrowser({ PATH: "" }, "linux")).toEqual({
    looked: [
      "google-chrome on PATH",
      "google-chrome-stable on PATH",
      "microsoft-edge on PATH",
      "chromium on PATH",
      "chromium-browser on PATH",
    ],
  });
});

test("macOS looks for Chrome in system and home Applications before Edge", async () => {
  const home = await folder();
  const binary = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const local = join(home, binary);
  await mkdir(join(local, ".."), { recursive: true });
  await writeFile(local, "", { mode: 0o755 });
  expect(await findBrowser({ HOME: home }, "darwin")).toBe(existsSync(binary) ? binary : local);
});

test("Windows checks all three installation folders in browser order", async () => {
  const env = {
    ProgramFiles: "X:\\Programs",
    "ProgramFiles(x86)": "X:\\32",
    LocalAppData: "X:\\User",
  };
  expect(await findBrowser(env, "win32")).toEqual({
    looked: [
      "X:\\Programs\\Google\\Chrome\\Application\\chrome.exe",
      "X:\\32\\Google\\Chrome\\Application\\chrome.exe",
      "X:\\User\\Google\\Chrome\\Application\\chrome.exe",
      "X:\\Programs\\Microsoft\\Edge\\Application\\msedge.exe",
      "X:\\32\\Microsoft\\Edge\\Application\\msedge.exe",
      "X:\\User\\Microsoft\\Edge\\Application\\msedge.exe",
      "X:\\Programs\\Chromium\\Application\\chrome.exe",
      "X:\\32\\Chromium\\Application\\chrome.exe",
      "X:\\User\\Chromium\\Application\\chrome.exe",
    ],
  });
});

const shot = { name: "shop.png", html: "<p>Shop</p>", width: 300, height: 100 };
const second = { ...shot, name: "shop.web.png" };
const options = { timeoutMs: 1500 };

// Each script records its own PID and profile. Closing the pipe or losing the parent ends the fixture.
const script = `#!/usr/bin/env node
const fs = require("node:fs");
const { Socket } = require("node:net");
const file = (name) => __dirname + "/" + name;
const mode = require("node:path").basename(__filename, ".cjs");
const flags = process.argv.slice(2);
const profile = flags.find(flag => flag.startsWith("--user-data-dir=")).split("=")[1];
fs.writeFileSync(file("started"), JSON.stringify({ pid: process.pid, profile, flags }));
if (mode === "quit") process.exit(1);
const requests = new Socket({ fd: 3 });
const replies = new Socket({ fd: 4 });
requests.on("end", () => process.exit());
setInterval(() => {
  if (process.ppid === 1 || !fs.existsSync(__dirname)) process.exit();
}, 250);
setTimeout(() => process.exit(1), 10000);
let buffer = "";
let pictures = 0;
requests.setEncoding("utf8").on("data", chunk => {
  buffer += chunk;
  while (buffer.includes("\\0")) {
    const end = buffer.indexOf("\\0");
    const { id, method } = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (method === "Page.captureScreenshot") {
      pictures++;
      fs.writeFileSync(file("taking"), String(pictures));
      if (mode === "invalid") return replies.write("oops\\0");
      if (mode === "null") return replies.write("null\\0");
      if (mode === "hang" || (mode === "stall" && pictures === 2)) return;
    }
    const result = { targetId: "t", sessionId: "s", frameTree: { frame: { id: "f" } }, data: "cG5n" };
    replies.write(JSON.stringify({ id, result }) + "\\0");
  }
});
`;

async function browser(mode: "quit" | "hang" | "stall" | "answer" | "invalid" | "null") {
  const name = `${mode}.cjs`;
  const cwd = await folder({ [name]: script });
  const path = join(cwd, name);
  await chmod(path, 0o755);
  const started = join(cwd, "started");
  const details = async () => JSON.parse(await readFile(started, "utf8"));
  onTestFinished(async () => {
    if (!existsSync(started)) return;
    const { pid } = await details();
    try {
      process.kill(pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  });
  async function expectStopped() {
    const { pid, profile, flags } = await details();
    expect(() => process.kill(pid, 0)).toThrowError(expect.objectContaining({ code: "ESRCH" }));
    expect(existsSync(profile)).toBe(false);
    expect(flags).toEqual(
      expect.arrayContaining([
        "--headless=new",
        "--remote-debugging-pipe",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--hide-scrollbars",
      ]),
    );
    expect(flags).not.toContain("--no-sandbox");
  }
  return { path, taking: join(cwd, "taking"), expectStopped };
}

test("a browser that quits immediately reports the first unsaved picture and removes its profile", async () => {
  const chrome = await browser("quit");
  await expect(capture(chrome.path, [shot], async () => {}, options)).rejects.toMatchObject({
    view: "shop.png",
    saved: 0,
    reason: "exited",
  });
  await chrome.expectStopped();
});

test("a browser that takes the next screenshot request without answering times out and is reaped", async () => {
  const chrome = await browser("stall");
  const saved: string[] = [];
  const run = capture(
    chrome.path,
    [shot, second],
    async (name) => {
      saved.push(name);
    },
    options,
  );
  await expect(run).rejects.toMatchObject({ view: "shop.web.png", saved: 1, reason: "timeout" });
  expect(saved).toEqual(["shop.png"]);
  expect(await readFile(chrome.taking, "utf8")).toBe("2");
  await chrome.expectStopped();
});

test("aborting during a screenshot stops the browser and rejects with the signal's own reason", async () => {
  const chrome = await browser("hang");
  const controller = new AbortController();
  const reason = new Error("Interrupted");
  const run = capture(chrome.path, [shot], async () => {}, {
    signal: controller.signal,
    timeoutMs: 5000,
  });
  const outcome = run.catch((error: unknown) => error);
  await expect.poll(() => existsSync(chrome.taking), { timeout: 3000 }).toBe(true);
  controller.abort(reason);
  expect(await outcome).toBe(reason);
  await chrome.expectStopped();
});

test("a failing save stops capture and passes the callback's error back unchanged", async () => {
  const chrome = await browser("answer");
  const full = new Error("Disk full");
  const run = capture(
    chrome.path,
    [shot, second],
    async (name, bytes) => {
      expect(name).toBe("shop.png");
      expect(Buffer.from(bytes).toString()).toBe("png");
      throw full;
    },
    options,
  );
  await expect(run).rejects.toBe(full);
  expect(await readFile(chrome.taking, "utf8")).toBe("1");
  await chrome.expectStopped();
});

test("an executable that cannot start fails capture and leaves no profile", async () => {
  const temp = await folder();
  vi.stubEnv("TMPDIR", temp);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const run = capture(join(temp, "missing"), [shot], async () => {}, options);
  await expect(run).rejects.toBeInstanceOf(CaptureError);
  await expect(run).rejects.toMatchObject({ view: "shop.png", saved: 0, reason: "exited" });
  expect(await readdir(temp)).toEqual([]);
});

test.each(["invalid", "null"] as const)(
  "a malformed reply (%s) rejects capture as a protocol failure and still removes the profile",
  async (mode) => {
    const chrome = await browser(mode);
    const temp = await folder();
    // Isolate the pipe reader so an uncaught exception cannot stop the rest of the suite.
    const probe = `
    import { capture, CaptureError } from "../src/platform/chrome.ts";
    try {
      await capture(process.argv[1], [${JSON.stringify(shot)}], async () => {}, { timeoutMs: 1500 });
    } catch (error) {
      if (!(error instanceof CaptureError)) throw error;
      console.log(error.view, error.saved, error.reason);
    }
  `;
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", probe, chrome.path], {
      cwd: import.meta.dirname,
      env: { ...process.env, TMPDIR: temp },
      encoding: "utf8",
      timeout: 5000,
    });
    const profiles = await readdir(temp);
    expect({ code: run.status, stdout: run.stdout, stderr: run.stderr, profiles }).toEqual({
      code: 0,
      stdout: "shop.png 0 protocol\n",
      stderr: "",
      profiles: [],
    });
    await chrome.expectStopped();
  },
);

test("a relative CHROME_PATH means the file here, not a program with that name on PATH", async () => {
  const cwd = await folder({ browser: "" });
  await chmod(join(cwd, "browser"), 0o755);
  const path = relative(process.cwd(), join(cwd, "browser"));
  expect(await findBrowser({ CHROME_PATH: path }, "linux")).toBe(join(cwd, "browser"));
});
