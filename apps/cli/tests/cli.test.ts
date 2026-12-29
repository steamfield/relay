/** Top-level help, version and failures shared by all commands. */
import { Effect } from "effect";
import { expect, test } from "vitest";
import { expectFailure, relay } from "./helpers/cli";

test("help lists every command and goes to stderr when no command was given", async () => {
  const { stdout, ...status } = await relay(["--help"]);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(stdout).toContain("relay <subcommand>");
  const commands = stdout.split("SUBCOMMANDS\n")[1];
  expect(
    commands
      ?.trim()
      .split("\n")
      .map((line) => line.trim().split(" ")[0]),
  ).toEqual([
    "check",
    "guide",
    "sheet",
    "rename",
    "extract",
    "add",
    "link",
    "open",
    "preview",
    "skill",
    "mcp",
  ]);
  expect(await relay([])).toEqual({ code: 2, stdout: "", stderr: stdout });
  const json = await relay(["--json"]);
  expect({ ...json, stdout: JSON.parse(json.stdout) }).toEqual({
    code: 2,
    stderr: "",
    stdout: {
      ok: false,
      error: {
        code: "Usage",
        message: "No command was given.",
        repair: "Run relay --help to see the commands.",
      },
    },
  });
});

test.each([
  ["relay", "relay <subcommand>"],
  ["check", "relay check [flags] <paths...>"],
  ["guide", "relay guide [flags] [<topic>]"],
])("%s help is also available as one JSON object", async (name, usage) => {
  const args = name === "relay" ? ["--help"] : [name, "--help"];
  const { stdout, ...status } = await relay(args);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(stdout).toContain(usage);
  const json = await relay([...args, "--json"]);
  expect({ ...json, stdout: JSON.parse(json.stdout) }).toEqual({
    code: 0,
    stderr: "",
    stdout: { ok: true, help: stdout.trimEnd() },
  });
});

test("version prints just the version or its JSON object", async () => {
  expect(await relay(["--version"])).toEqual({ code: 0, stderr: "", stdout: "0.0.0-test\n" });
  const { stdout, ...status } = await relay(["--version", "--json"]);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({ ok: true, version: "0.0.0-test" });
});

test("an unknown command points to help", async () => {
  await expectFailure(["draw"], {
    code: "Usage",
    message: 'There is no command "draw".',
    repair: "Run relay --help to see the commands.",
  });
});

test("a bug prints one line unless RELAY_DEBUG=1 and only then includes its stack", async () => {
  const bug = new Error("Cannot draw\nthis view.");
  const program = Effect.die(bug);
  const message = "Relay hit a bug. Cannot draw\nthis view.";
  const repair = "Set RELAY_DEBUG=1 and run it again to see where.";
  for (const setting of [undefined, "0", "1"]) {
    const debug = setting === "1";
    const options = { program, env: setting ? { RELAY_DEBUG: setting } : undefined };
    const stack = debug ? `${bug.stack}\n` : "";
    expect(await relay(["check", "-"], options)).toEqual({
      code: 2,
      stdout: "",
      stderr: `relay: Relay hit a bug. Cannot draw this view. ${repair}\n${stack}`,
    });
    const { stdout, ...status } = await relay(["check", "-", "--json"], options);
    expect(status).toEqual({ code: 2, stderr: "" });
    expect(JSON.parse(stdout)).toEqual({
      ok: false,
      error: { code: "Defect", message, repair, ...(debug && { stack: bug.stack }) },
    });
  }
});

test.each(["--json=1", "--json=yes", "--json=on", "--json=true"])(
  "%s also turns a parsing mistake and help into JSON",
  async (flag) => {
    const mistake = await relay(["check", flag, "--bad"]);
    expect({ code: mistake.code, stderr: mistake.stderr }).toEqual({ code: 2, stderr: "" });
    expect(JSON.parse(mistake.stdout)).toMatchObject({ ok: false, error: { code: "Usage" } });
    expect(JSON.parse((await relay(["--help", flag])).stdout)).toMatchObject({ ok: true });
  },
);

test.each([
  ["sheet", ["sheet", "a.md", "--out", ""], "--out needs a value."],
  ["sheet", ["sheet", "a.md", "--out="], "--out needs a value."],
  [
    "rename",
    ["rename", "a.md", "a.b", "c", "--line", "0"],
    '"0" doesn’t work for --line. Expected a line number, from 1.',
  ],
  [
    "rename",
    ["rename", "a.md", "a.b", "c", "--line", "1.5"],
    '"1.5" doesn’t work for --line. Expected a line number, from 1.',
  ],
  [
    "preview",
    ["preview", "a.md", "--port", "0"],
    '"0" doesn’t work for --port. Expected a port from 1 to 65535.',
  ],
])("%s refuses a value it can’t use before it reads the file", async (_name, args, message) => {
  const { code, stdout, stderr } = await relay(args);
  expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
  expect(stderr).toContain(`relay: ${message} Usage: relay `);
});
