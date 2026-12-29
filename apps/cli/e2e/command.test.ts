/** The built command across process boundaries, including real pipes and signals. */
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, open, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { text } from "node:stream/consumers";
import { expect, onTestFinished, test } from "vitest";
import { folder } from "../tests/helpers/cli";

const root = resolve(import.meta.dirname, "../../..");
const bin = join(root, "dist/cli/relay.js");

function watch(child: ChildProcess, group = false) {
  const closed = once(child, "close");
  onTestFinished(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      if (group && child.pid) process.kill(-child.pid, "SIGKILL");
      else child.kill("SIGKILL");
    }
    await closed;
  });
  return closed;
}

async function run(cwd: string, args: string[], stdin = "", command = "relay") {
  const child = spawn(process.execPath, [command, ...args], { cwd });
  const closed = watch(child);
  child.stdin.end(stdin);
  const [[code], stdout, stderr] = await Promise.all([
    closed,
    text(child.stdout),
    text(child.stderr),
  ]);
  return { code, stdout, stderr };
}

async function linked() {
  const cwd = await folder();
  await symlink(bin, join(cwd, "relay"));
  return cwd;
}

test("the symlink reads real stdin from outside the project", async () => {
  const stdin = "```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n```\n";
  expect(await run(await linked(), ["check", "-"], stdin)).toEqual({
    code: 0,
    stderr: "",
    stdout: `stdin: 1 diagram, 2 parts, checked for a 1088 px column

  line 1   2 parts   404 x 72   phone 224 x 72 of 328
`,
  });
});

test("the built version matches the root package", async () => {
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  expect(await run(await linked(), ["--version"])).toEqual({
    code: 0,
    stdout: `${version}\n`,
    stderr: "",
  });
});

test.each([
  ["author", "author-guide.md"],
  ["systems", "large-systems.md"],
])("the symlink finds the bundled %s guide", async (topic, file) => {
  const markdown = await readFile(join(root, "docs", file), "utf8");
  const { stdout, ...status } = await run(await linked(), ["guide", topic]);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(stdout).toContain(markdown);
});

test("check big.md | head -1 exits quietly when the reader closes the pipe", async () => {
  // Each unknown node is echoed in full. The report exceeds 1 MiB and would normally exit 1.
  const id = "x".repeat(30_000);
  const fence = `\`\`\`mermaid\nflowchart LR\nA --> B\n%%@relay 1\n%%@kind ${id} client\n\`\`\`\n`;
  const cwd = await folder({ "big.md": fence.repeat(45) });
  // pipefail also checks Relay's exit status. The shell connects the two with an OS pipe.
  const pipe = spawn(
    "bash",
    ["-o", "pipefail", "-c", '"$1" "$2" check big.md | head -1', "bash", process.execPath, bin],
    {
      cwd,
      detached: true,
    },
  );
  expect(await Promise.all([watch(pipe, true), text(pipe.stdout), text(pipe.stderr)])).toEqual([
    [0, null],
    "big.md: Review the marked errors before publishing.\n",
    "",
  ]);
});

test("SIGINT while waiting for more stdin exits 130", async () => {
  const child = spawn(process.execPath, [bin, "check", "-"]);
  const closed = watch(child);
  // A write larger than the pipe can drain only once the command starts reading. Keep stdin open.
  if (!child.stdin.write(Buffer.alloc(1024 * 1024, 32))) await once(child.stdin, "drain");
  child.kill("SIGINT");
  expect(await Promise.all([closed, text(child.stdout), text(child.stderr)])).toEqual([
    [130, null],
    "",
    "",
  ]);
});

test("stdin that never ends is refused once it holds more than Relay reads", async () => {
  const child = spawn(process.execPath, [bin, "check", "-"]);
  const closed = watch(child);
  // The command can close its end while this is still being written.
  child.stdin.on("error", () => {});
  child.stdin.write(Buffer.alloc(3 * 1024 * 1024, 32));
  expect(await Promise.all([closed, text(child.stdout), text(child.stderr)])).toEqual([
    [2, null],
    "",
    "relay: Document exceeds 2 MiB. Divide the document into smaller articles.\n",
  ]);
});

test.each(["radio.md", "missing.md"])(
  "a result for %s that can't be written isn't reported as success",
  async (file) => {
    const cwd = await folder({
      "radio.md": "```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n```\n",
    });
    const readOnly = await open(join(cwd, "radio.md"), "r");
    onTestFinished(() => readOnly.close());
    const child = spawn(process.execPath, [bin, "check", file, "--json"], {
      cwd,
      stdio: ["ignore", readOnly.fd, "pipe"],
    });
    expect(await watch(child)).toEqual([2, null]);
  },
);

test("a second SIGINT stops a command whose output nobody reads", async () => {
  const id = "x".repeat(30_000);
  const fence = `\`\`\`mermaid\nflowchart LR\nA --> B\n%%@relay 1\n%%@kind ${id} client\n\`\`\`\n`;
  const cwd = await folder({ "big.md": fence.repeat(45) });
  const child = spawn(process.execPath, [bin, "check", "big.md", "--json"], { cwd });
  const closed = watch(child);
  await once(child.stdout, "readable");
  child.kill("SIGINT");
  child.kill("SIGINT");
  const again = setInterval(() => child.kill("SIGINT"), 50);
  onTestFinished(() => clearInterval(again));
  await once(child, "exit");
  child.stdout.resume();
  expect((await closed)[0]).toBe(130);
});

test("a page that can't be finished leaves the old one as it was", async () => {
  const cwd = await folder({ "radio.md": "```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n```\n" });
  await mkdir(join(cwd, "out"));
  await writeFile(join(cwd, "out/index.html"), "old page", { mode: 0o600 });
  // The shell caps every file the command writes at 512 or 1,024 bytes, as a full disk would.
  const limited = 'ulimit -f 1; exec "$1" "$2" sheet radio.md --out out';
  const shell = spawn("bash", ["-c", limited, "bash", process.execPath, bin], { cwd });
  expect(await watch(shell)).toEqual([2, null]);
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toBe("old page");
  expect((await run(cwd, ["sheet", "radio.md", "--out", "out"], "", bin)).code).toBe(0);
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toContain("<figure>");
  expect((await stat(join(cwd, "out/index.html"))).mode & 0o777).toBe(0o600);
  expect(await readdir(join(cwd, "out"))).toEqual(["index.html"]);
});
