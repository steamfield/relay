/** Checks through the command parser, with the output a person and a script each see. */
import { chmod, symlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { expectFailure, folder, relay } from "./helpers/cli";

const shop = `# Shop

\`\`\`mermaid
flowchart LR
  web[Website] --> orders[Orders] --> bank[Bank]

  %%@relay 1
  %%@view shop "Shop"
\`\`\`

\`\`\`mermaid
flowchart LR
  web[Website] --> intake[Order intake] --> rules[Business rules] --> writer[Order writer] --> bank[Bank]

  %%@relay 1
  %%@view shop.orders
\`\`\`
`;
const message =
  "Orders is written left to right but drawn top to bottom. It needs 864 px and its column has 640.";
const repair =
  "To save 224 px, shorten a name or subtitle, at about 8 px a character: Business rules (up to 36 px), Order intake (up to 21 px), Order writer (up to 19 px). Or take a step out of its longest path.";

test("check prints nested views before their repairs and only fails warnings in strict mode", async () => {
  const cwd = await folder({ "shop.md": shop });
  const args = ["check", "shop.md", "--width", "640"];
  const stdout = `shop.md: 2 diagrams, 6 parts, checked for a 640 px column

  shop            3 parts   640 x 94    phone 136 x 258 of 328
    shop.orders   3 parts   172 x 440   phone 163 x 414 of 328   turned, needs 864

shop.md:16 warning W_FOLD ${message}
  ${repair}
`;
  expect(await relay(args, { cwd })).toEqual({ code: 0, stdout, stderr: "" });
  expect(await relay([...args, "--strict"], { cwd })).toEqual({ code: 1, stdout, stderr: "" });
});

test("JSON keeps the view tree and offsets including the BOM and CRLFs through a symlink", async () => {
  const cwd = await folder({ "shop.md": `\uFEFF${shop.replaceAll("\n", "\r\n")}` });
  await symlink("shop.md", join(cwd, "my shop.md"));
  const { stdout, ...status } = await relay(["check", "my shop.md", "--width", "640", "--json"], {
    cwd,
  });
  expect(status).toEqual({ code: 0, stderr: "" });
  const range = { start: 292, end: 303, line: 16, column: 11, endColumn: 22 };
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    file: "my shop.md",
    version: 1,
    phoneWidth: 328,
    skipped: [],
    column: 640,
    valid: true,
    message: "All selected diagrams are valid.",
    parts: 6,
    diagrams: [
      [
        {
          path: "shop",
          title: "Shop",
          line: 3,
          parts: 3,
          wide: { width: 640, height: 94 },
          fit: { kind: "fits" },
          phone: { width: 136, height: 258, scrolls: false },
        },
        {
          path: "shop.orders",
          title: "Orders",
          line: 11,
          parts: 3,
          wide: { width: 172, height: 440 },
          fit: {
            kind: "turned",
            needs: 864,
            savings: [
              { id: "rules", saves: 36 },
              { id: "intake", saves: 21 },
              { id: "writer", saves: 19 },
            ],
            labels: 0,
          },
          phone: { width: 163, height: 414, scrolls: false },
        },
      ],
    ],
    findings: [
      {
        code: "W_FOLD",
        severity: "warning",
        message,
        repair,
        range,
        block: 2,
        path: "shop.orders",
        pathRange: range,
        stage: "layout",
      },
    ],
  });
});

test("both errors name their own line and leave the command successful in JSON", async () => {
  const broken = shop.replace(
    '%%@view shop "Shop"',
    '%%@view shop "Shop"\n  %%@kind nobody client',
  );
  const cwd = await folder({ "shop.md": broken });
  const args = ["check", "shop.md"];
  expect(await relay(args, { cwd })).toEqual({
    code: 1,
    stderr: "",
    stdout: `shop.md: Review the marked errors before publishing.

shop.md:9 error E_REFERENCE Unknown node nobody.
  Use one of: web, orders, bank.

shop.md:17 error E_REFERENCE Missing parent view shop.
  Place the child directly after its parent in the same run.
`,
  });
  const { stdout, ...status } = await relay([...args, "--json"], { cwd });
  expect(status).toEqual({ code: 1, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    file: "shop.md",
    version: 1,
    phoneWidth: 328,
    skipped: [],
    column: 1088,
    valid: false,
    diagrams: [],
    parts: 0,
    message: "Review the marked errors before publishing.",
    findings: [
      {
        code: "E_REFERENCE",
        severity: "error",
        line: 9,
        message: "Unknown node nobody.",
        repair: "Use one of: web, orders, bank.",
        column: 11,
        range: { start: 127, end: 133, line: 9, column: 11, endColumn: 17 },
        expected: ["web", "orders", "bank"],
        actual: "nobody",
        block: 1,
        stage: "story",
      },
      {
        code: "E_REFERENCE",
        severity: "error",
        line: 17,
        message: "Missing parent view shop.",
        repair: "Place the child directly after its parent in the same run.",
        column: 11,
        range: { start: 300, end: 304, line: 17, column: 11, endColumn: 15 },
        path: "shop.orders",
        pathRange: { start: 300, end: 311, line: 17, column: 11, endColumn: 22 },
        block: 2,
        stage: "view",
      },
    ],
  });
});

test("a document without a Relay diagram on stdin needs fixing", async () => {
  const stdin = "# Notes";
  const message = "No diagrams found. Add a mermaid fence with a diagram Relay draws.";
  expect(await relay(["check", "-"], { stdin })).toEqual({
    code: 1,
    stdout: `stdin: ${message}\n`,
    stderr: "",
  });
  const { stdout, ...status } = await relay(["check", "-", "--json"], { stdin });
  expect(status).toEqual({ code: 1, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({
    ok: true,
    file: "stdin",
    version: 1,
    phoneWidth: 328,
    skipped: [],
    column: 1088,
    valid: false,
    message,
    diagrams: [],
    parts: 0,
    findings: [],
  });
});

test("check lists all six kinds in source order at the default width", async () => {
  const stdin = [
    "flowchart LR\nA --> B\n%%@relay 1",
    "sequenceDiagram\n%%@relay 1\nA->>B: Hi",
    "stateDiagram-v2\nIdle --> Busy\n%%@relay 1",
    "erDiagram\nUSER ||--o{ ORDER : places\n%%@relay 1",
    "classDiagram\nCat --|> Pet\n%%@relay 1",
    "gantt\nBuild :build, 2026-01-01, 3d\n%%@relay 1",
  ]
    .map((body) => `\`\`\`mermaid\n${body}\n\`\`\`\n`)
    .join("");
  expect(await relay(["check", "-", "--strict"], { stdin })).toEqual({
    code: 0,
    stderr: "",
    stdout: `stdin: 6 diagrams, 11 parts, checked for a 1088 px column

  line 1    2 parts              404 x 72    phone 224 x 72 of 328
  line 6    2 parts, 1 message   472 x 146   phone 328 x 132 of 328
  line 11   2 states             240 x 76    phone 142 x 162 of 328
  line 16   2 tables             673 x 77    phone 288 x 184 of 328
  line 21   2 classes            673 x 72    phone 288 x 176 of 328
  line 26   1 task               1088 x 95   phone 328 x 134 of 328
`,
  });
});

test.each([
  ["480", 224],
  ["1088", 404],
])("width %s works with a file named --help after --", async (width, drawn) => {
  const cwd = await folder({ "--help": "```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n```\n" });
  expect(await relay(["check", "--width", width, "--", "--help"], { cwd })).toEqual({
    code: 0,
    stderr: "",
    stdout: `--help: 1 diagram, 2 parts, checked for a ${width} px column

  line 1   2 parts   ${drawn} x 72   phone 224 x 72 of 328
`,
  });
});

const usage = "Usage: relay check <file|folder|pattern>... [--width <px>] [--strict] [--json]";
test.each([
  ["check", "The <paths> argument is missing."],
  ["check x --wide", "There is no option --wide."],
  ["check x --width", "--width needs a value."],
  [
    "check x --width 480 --width 640",
    '"2 occurrences" doesn’t work for --width. Expected at most 1 value.',
  ],
])("%s explains how to run check", async (command, message) => {
  await expectFailure(command.split(" "), { code: "Usage", message, repair: usage });
});

test.each(["479", "1089", "640.5", "wide"])("width %s gives the allowed range", async (width) => {
  await expectFailure(["check", "x", "--width", width], {
    code: "Usage",
    message: `"${width}" doesn’t work for --width. Expected a whole number of pixels from 480 to 1088.`,
    repair: usage,
  });
});

test.each([
  ["missing.md", "There is no file at missing.md.", "Check the path."],
  ["bad.md", "bad.md is not UTF-8 text.", "Save it as UTF-8."],
  ["-", "stdin is not UTF-8 text.", "Save it as UTF-8."],
])("check explains why it cannot read %s", async (file, message, repair) => {
  const stdin = Buffer.from([0xff]);
  const cwd = await folder({ "bad.md": stdin });
  await expectFailure(["check", file], { code: "InputError", message, repair }, { cwd, stdin });
});

test.skipIf(process.getuid?.() === 0)("a file without read permission names the path", async () => {
  const cwd = await folder({ "private.md": shop });
  await chmod(join(cwd, "private.md"), 0);
  await expectFailure(
    ["check", "private.md"],
    {
      code: "InputError",
      message: "You have no permission to read private.md.",
      repair: "Check the path.",
    },
    { cwd },
  );
});

test.each([
  ["empty.md", "E_INPUT", "Expected nonempty Markdown.", "Paste a complete UTF-8 document."],
  ["large.md", "E_LIMIT", "Document exceeds 2 MiB.", "Divide the document into smaller articles."],
])("check passes on the library diagnostic for %s", async (file, diagnostic, message, repair) => {
  const cwd = await folder({ [file]: file === "empty.md" ? "" : "x".repeat(2 ** 21 + 1) });
  await expectFailure(
    ["check", file],
    { code: "InputError", diagnostic, message, repair },
    { cwd },
  );
});

test("check lists unsupported fences on stdin in source order", async () => {
  const stdin =
    "~~~mermaid\nflowchart LR\nA --> B\n~~~\n~~~mermaid\narchitecture-beta\n~~~\n~~~mermaid\nC4Context\n~~~\n";
  const printed = await relay(["check", "-", "--json"], { stdin });
  expect(printed).toMatchObject({ code: 0, stderr: "" });
  expect(JSON.parse(printed.stdout)).toMatchObject({
    ok: true,
    valid: true,
    findings: [],
    phoneWidth: 328,
    skipped: [
      {
        block: 2,
        line: 5,
        type: "architecture-beta",
        reason: "Relay doesn’t draw this type of diagram.",
      },
      { block: 3, line: 8, type: "C4Context", reason: "Relay doesn’t draw this type of diagram." },
    ],
  });
});
