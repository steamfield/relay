/** What a person sees when checking one or more Markdown files. */
import { execFile } from "node:child_process";
import { chmod, mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { expectFailure, folder, relay } from "./helpers/cli";

const ordinary = "~~~mermaid\nflowchart LR\nA --> B\n~~~\n";
const broken = "~~~mermaid\nflowchart LR\na[Shop --> b\n~~~\n";
const clean = { code: 0, stderr: "", stdout: "1 file, 1 diagram, 0 errors, 0 warnings.\n" };

test("a literal bracketed name wins over a pattern and journey is listed without a warning", async () => {
  const cwd = await folder({
    "[old].md": `${ordinary}\n~~~mermaid\njourney\ntitle Day\n~~~\n`,
    "o.md": broken,
  });
  expect(await relay(["check", "[old].md", "--strict"], { cwd })).toEqual({
    code: 0,
    stderr: "",
    stdout:
      "[old].md: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72 of 328\n\n[old].md:6 skipped journey. Relay doesn’t draw this type of diagram.\n",
  });
});

test.each(["docs", "docs/**/*.md"])(
  "%s skips hidden paths, dependencies and links to a parent",
  async (argument) => {
    const cwd = await folder({ "outside.md": broken });
    for (const dir of ["nested", "node_modules", ".hidden"]) {
      await mkdir(join(cwd, "docs", dir), { recursive: true });
      await writeFile(join(cwd, "docs", dir, "a.md"), ordinary);
    }
    await symlink("../..", join(cwd, "docs/nested/up"));
    expect(await relay(["check", argument], { cwd })).toEqual(clean);
  },
);

test("mixed paths count each file once, including blank files and explicit non-Markdown", async () => {
  const cwd = await folder({
    "a.MD": ordinary,
    "b.MarkDown": "  ",
    "c.md": "",
    "d.txt": ordinary,
    ".secret.md": broken,
  });
  expect(await relay(["check", "d.txt", ".", "./a.MD", "*.MD"], { cwd })).toEqual({
    code: 0,
    stdout: "4 files, 2 diagrams, 0 errors, 0 warnings.\n",
    stderr: "",
  });
});

test("a read failure leaves later diagrams in the report in path order", async () => {
  const cwd = await folder({
    "a.md": Buffer.from([255]),
    "b.md": "a".repeat(2 ** 21 + 1),
    "c.md": ordinary,
  });
  expect(await relay(["check", "c.md", "b.md", "a.md"], { cwd })).toEqual({
    code: 1,
    stderr: "",
    stdout:
      "a.md: a.md is not UTF-8 text. Save it as UTF-8.\n\nb.md: Document exceeds 2 MiB. Divide the document into smaller articles.\n\n3 files, 1 diagram, 2 errors, 0 warnings.\n",
  });
});

test("JSON lists empty and oversized files with their own outcomes", async () => {
  const cwd = await folder({ "a.md": "", "b.md": "a".repeat(2 ** 21 + 1) });
  const { stdout, ...status } = await relay(["check", "b.md", "a.md", "--json"], { cwd });
  expect(status).toEqual({ code: 1, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    passed: false,
    version: 1,
    valid: false,
    files: [
      {
        file: "a.md",
        version: 1,
        phoneWidth: 328,
        skipped: [],
        column: 1088,
        valid: false,
        message: "No diagrams found. Add a mermaid fence with a diagram Relay draws.",
        diagrams: [],
        parts: 0,
        findings: [],
      },
      {
        file: "b.md",
        error: {
          message: "Document exceeds 2 MiB.",
          repair: "Divide the document into smaller articles.",
          diagnostic: "E_LIMIT",
        },
      },
    ],
    totals: { files: 2, diagrams: 0, errors: 1, warnings: 0 },
  });
});

test("a folder of prose fails without listing each file", async () => {
  const cwd = await folder({ "notes.md": "# Notes", "more.md": "More" });
  const message =
    "No recognized diagrams found. Check the paths or add a mermaid fence with a diagram Relay draws.";
  expect(await relay(["check", "."], { cwd })).toEqual({
    code: 1,
    stderr: "",
    stdout: `${message}\n\n2 files, 0 diagrams, 0 errors, 0 warnings.\n`,
  });
  const report = await relay(["check", ".", "--json"], { cwd });
  expect(JSON.parse(report.stdout)).toMatchObject({ passed: false, message });
});

test.each([
  [["a.txt", "missing.md"], "There is no file at missing.md.", "Check the path."],
  [["a.txt", "-"], "Stdin cannot be combined with other paths.", "Use relay check - on its own."],
  [
    ["."],
    'No Markdown files found for ".".',
    "Name a Markdown file or check the folder or pattern.",
  ],
  [
    ["*.md"],
    'No Markdown files found for "*.md".',
    "Name a Markdown file or check the folder or pattern.",
  ],
  [["[abc"], "Invalid pattern [abc.", "Close each bracket or brace."],
] as const)("invalid paths %j stop before checking", async (paths, message, repair) => {
  const cwd = await folder({ "a.txt": broken });
  await expectFailure(["check", ...paths], { code: "InputError", message, repair }, { cwd });
});

test("a warning by itself fails a folder only in strict mode", async () => {
  const cwd = await folder({ "bad.md": broken });
  const stdout =
    "bad.md: Relay can’t draw the diagrams here. The warnings say why.\n\nbad.md:1 skipped flowchart. Unclosed node label: the `[` has no closing `]`.\n\nbad.md:3 warning E_SYNTAX Unclosed node label: the `[` has no closing `]`.\n  Add ] to close it.\n\n1 file, 0 diagrams, 0 errors, 1 warning.\n";
  expect(await relay(["check", "."], { cwd })).toEqual({ code: 0, stderr: "", stdout });
  expect(await relay(["check", ".", "--strict"], { cwd })).toEqual({ code: 1, stderr: "", stdout });
});

test("a folder named through a link is searched, and a dangling link in it is reported", async () => {
  const cwd = await folder({});
  await mkdir(join(cwd, "real"));
  await writeFile(join(cwd, "real/a.md"), ordinary);
  await symlink("real", join(cwd, "docs"));
  expect(await relay(["check", "docs"], { cwd })).toEqual(clean);
  await symlink("gone.md", join(cwd, "real/b.md"));
  expect(await relay(["check", "docs"], { cwd })).toEqual({
    code: 1,
    stderr: "",
    stdout:
      "docs/b.md: There is no file at docs/b.md. Check the path.\n\n2 files, 1 diagram, 1 error, 0 warnings.\n",
  });
});

test("a wildcard doesn't follow a link or a hidden folder, and a pattern that names one does", async () => {
  const cwd = await folder({ "outside.md": ordinary });
  await mkdir(join(cwd, "docs/.notes"), { recursive: true });
  await writeFile(join(cwd, "docs/.notes/a.md"), ordinary);
  await symlink("..", join(cwd, "docs/up"));
  expect(await relay(["check", "docs/up/*.md"], { cwd })).toEqual(clean);
  expect(await relay(["check", "docs/.notes/*.md"], { cwd })).toEqual(clean);
  await expectFailure(
    ["check", "docs/*/*.md"],
    {
      code: "InputError",
      message: 'No Markdown files found for "docs/*/*.md".',
      repair: "Name a Markdown file or check the folder or pattern.",
    },
    { cwd },
  );
});

test.each(["../docs/*.md", "./../docs/*.md", "../*/a.md"])(
  "%s reaches a folder beside the working folder",
  async (pattern) => {
    const root = await folder({});
    for (const dir of ["app", "docs"]) await mkdir(join(root, dir));
    await writeFile(join(root, "docs/a.md"), ordinary);
    expect(await relay(["check", pattern], { cwd: join(root, "app") })).toEqual(clean);
  },
);

test("an absolute pattern works below a linked folder", async () => {
  const cwd = await folder({});
  await mkdir(join(cwd, "real"));
  await writeFile(join(cwd, "real/a.md"), ordinary);
  await symlink("real", join(cwd, "linked"));
  expect(await relay(["check", join(cwd, "linked/*.md")], { cwd: await folder({}) })).toEqual(
    clean,
  );
});

test.skipIf(process.platform === "win32")("a named pipe is read like a file", async () => {
  const cwd = await folder({});
  const pipe = join(cwd, "pipe");
  await promisify(execFile)("mkfifo", [pipe]);
  const [run] = await Promise.all([relay(["check", "pipe"], { cwd }), writeFile(pipe, ordinary)]);
  expect(run).toEqual({
    code: 0,
    stderr: "",
    stdout:
      "pipe: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72 of 328\n",
  });
});

test.skipIf(process.getuid?.() === 0)(
  "an unreadable folder stops discovery before any checks",
  async () => {
    const cwd = await folder({ "a.md": broken });
    const dir = join(cwd, "private");
    await mkdir(dir);
    await chmod(dir, 0);
    try {
      await expectFailure(
        ["check", "a.md", "private"],
        {
          code: "InputError",
          message: "You have no permission to read private.",
          repair: "Check the path.",
        },
        { cwd },
      );
    } finally {
      await chmod(dir, 0o700);
    }
  },
);

test("a folder lists skipped fences even without findings", async () => {
  const cwd = await folder({ "mixed.md": `${ordinary}~~~mermaid\narchitecture-beta\n~~~\n` });
  expect(await relay(["check", "."], { cwd })).toEqual({
    code: 0,
    stderr: "",
    stdout:
      "mixed.md: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72 of 328\n\nmixed.md:5 skipped architecture-beta. Relay doesn’t draw this type of diagram.\n\n1 file, 1 diagram, 0 errors, 0 warnings.\n",
  });
});

test.each([
  [ordinary, true, true],
  [broken, true, false],
  [broken.replace("a[Shop", "%%@relay 1\na[Shop"), false, false],
])(
  "JSON reports the check outcome for stdin and folders with %s",
  async (stdin, normal, strict) => {
    const cwd = await folder({ "file.md": stdin, "notes.md": "# Notes" });
    for (const path of ["-", "."]) {
      for (const flags of [[], ["--strict"]]) {
        const run = await relay(["check", path, "--json", ...flags], { cwd, stdin });
        const passed = flags.length ? strict : normal;
        expect(run.code).toBe(passed ? 0 : 1);
        expect(JSON.parse(run.stdout)).toMatchObject({ ok: true, passed, valid: normal });
      }
    }
  },
);
