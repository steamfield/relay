/** What agents can install and whether the instructions they get work with this CLI. */
import {
  link,
  mkdir,
  readdir,
  readFile,
  readlink,
  stat,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";
import { loop } from "../src/guide/loop";
import { skillText } from "../src/guide/skill";
import { expectFailure, folder, relay } from "./helpers/cli";

const install = ["skill", "install"];
const targets = (base: string) =>
  [
    join(base, ".claude/skills/relay/SKILL.md"),
    join(base, ".agents/skills/relay/SKILL.md"),
  ] as const;

test("install writes both home skills once and leaves identical files alone", async () => {
  const HOME = await folder();
  const files = targets(HOME);
  const options = { env: { HOME } };
  expect(await relay(install, options)).toEqual({
    code: 0,
    stderr: "",
    stdout: `Installed ${files[0]}\nInstalled ${files[1]}\n`,
  });
  for (const file of files) {
    expect(await readFile(file, "utf8")).toBe(skillText);
    await utimes(file, 1, 1);
  }
  expect(await relay(install, options)).toEqual({
    code: 0,
    stderr: "",
    stdout: `Unchanged ${files[0]}\nUnchanged ${files[1]}\n`,
  });
  for (const file of files) expect((await stat(file)).mtimeMs).toBe(1000);
});

test("a conflict in the second location leaves both alone until --force", async () => {
  const HOME = await folder();
  const [first, second] = targets(HOME);
  await mkdir(dirname(second), { recursive: true });
  await writeFile(second, "my edits");
  const options = { env: { HOME } };
  await expectFailure(
    install,
    {
      code: "SkillConflict",
      message: `A different skill is at ${second}.`,
      repair: "Look at it first, then use --force to replace it.",
    },
    options,
  );
  expect(await readdir(HOME)).toEqual([".agents"]);
  expect(await readFile(second, "utf8")).toBe("my edits");
  const { stdout, ...status } = await relay([...install, "--force", "--json"], options);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    files: [
      { path: first, action: "written" },
      { path: second, action: "written" },
    ],
  });
  for (const file of [first, second]) expect(await readFile(file, "utf8")).toBe(skillText);
});

test.each(["file", "dangling", "directory"])("--force refuses a %s symlink", async (kind) => {
  const HOME = await folder();
  const outside = await folder({ saved: "keep this" });
  const target =
    kind === "directory" ? outside : join(outside, kind === "file" ? "saved" : "absent");
  const link = kind === "directory" ? join(HOME, ".agents") : targets(HOME)[1];
  await mkdir(dirname(link), { recursive: true });
  await symlink(target, link);
  await expectFailure(
    [...install, "--force"],
    {
      code: "SkillConflict",
      message: `${link} is a link or isn’t a normal file or folder, and Relay won’t write through it.`,
      repair: "Move it aside, or save what relay skill install --print prints.",
    },
    { env: { HOME } },
  );
  expect(await readlink(link)).toBe(target);
  expect(await readdir(HOME)).toEqual([".agents"]);
  expect(await readdir(outside)).toEqual(["saved"]);
  expect(await readFile(join(outside, "saved"), "utf8")).toBe("keep this");
});

test("--project installs in a folder with spaces and leaves home alone", async () => {
  const HOME = await folder();
  const cwd = join(await folder(), "my project");
  await mkdir(cwd);
  const [first, second] = targets(cwd);
  expect(await relay([...install, "--project"], { cwd, env: { HOME } })).toEqual({
    code: 0,
    stderr: "",
    stdout: `Installed ${first}\nInstalled ${second}\n`,
  });
  for (const file of [first, second]) expect(await readFile(file, "utf8")).toBe(skillText);
  expect(await readdir(HOME)).toEqual([]);
});

test("install explains how to proceed without a home folder", async () => {
  await expectFailure(install, {
    code: "InputError",
    message: "HOME isn’t set, so Relay doesn’t know where your skills are.",
    repair: "Set HOME, or use --project or --print.",
  });
});

test("--print returns the short skill as Markdown or JSON without writing anything", async () => {
  const cwd = await folder();
  const args = [...install, "--print"];
  expect(await relay(args, { cwd })).toEqual({ code: 0, stderr: "", stdout: skillText });
  expect(skillText).toMatch(/^---\nname: relay\ndescription: .+\n---\n/);
  expect(skillText.trimEnd().split("\n").length).toBeLessThan(60);
  const { stdout, ...status } = await relay([...args, "--json"], { cwd, env: { HOME: cwd } });
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({ ok: true, text: skillText, files: [] });
  expect(await readdir(cwd)).toEqual([]);
});

const docsPage = (name: string) =>
  readFile(resolve(import.meta.dirname, "../../../docs", name), "utf8");

test.each([
  ["skill", skillText],
  ["loop", loop],
  ["getting started page", await docsPage("getting-started.md")],
  ["command page", await docsPage("command.md")],
  ["agents page", await docsPage("agents.md")],
  ["large systems guide", await docsPage("large-systems.md")],
])("the %s names real commands and flags", async (_, markdown) => {
  // A flag in the prose belongs to the preceding command in the same section.
  const examples = markdown
    .split(/^#+ /m)
    .flatMap((section) => section.split(/npx (?:-y )?@steamfield\/relay /).slice(1));
  expect(examples.length).toBeGreaterThan(0);
  for (const example of examples) {
    const [command = "", argument] = example.split(/[`\n]/)[0]?.split(/\s+/) ?? [];
    const path = command === "skill" ? [command, argument ?? ""] : [command];
    const { stdout, ...status } = await relay([...path, "--help"]);
    expect(status, example).toEqual({ code: 0, stderr: "" });
    expect(stdout).toContain(`USAGE\n  relay ${path.join(" ")} `);
    const flags = [...stdout.matchAll(/^ {2}(--[\w-]+)[, ]/gm)].map((match) => match[1]);
    for (const [flag] of example.matchAll(/--[a-z][\w-]*/g)) expect(flags, command).toContain(flag);
    if (command === "guide" && argument && !argument.startsWith("-")) {
      expect((await relay(["guide", argument])).code).toBe(0);
    }
  }
});

test("--force leaves another file alone that shares its contents with the old skill", async () => {
  const HOME = await folder({ "notes.md": "keep this" });
  const [first] = targets(HOME);
  await mkdir(dirname(first), { recursive: true });
  await link(join(HOME, "notes.md"), first);
  expect((await relay([...install, "--force"], { env: { HOME } })).code).toBe(0);
  expect(await readFile(first, "utf8")).toBe(skillText);
  expect(await readFile(join(HOME, "notes.md"), "utf8")).toBe("keep this");
});

test("a place that can't be written is named", async () => {
  const HOME = await folder();
  await mkdir(join(HOME, ".agents"), { mode: 0o555 });
  const { code, stderr } = await relay(install, { env: { HOME } });
  expect(code).toBe(2);
  expect(stderr).toContain(
    `could not install the skill at ${targets(HOME)[1]} (PermissionDenied).`,
  );
});
