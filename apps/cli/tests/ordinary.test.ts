/** Ordinary fences use the same diagnostics as marked ones at a different severity. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { folder, relay } from "./helpers/cli";

test("sheet draws an ordinary flowchart", async () => {
  const cwd = await folder({ "a.md": "~~~mermaid\nflowchart LR\nA --> B\n~~~\n" });
  expect(await relay(["sheet", "a.md", "--out", "out"], { cwd })).toEqual({
    code: 0,
    stderr: "",
    stdout:
      "a.md: 1 diagram, 2 parts, checked for a 1088 px column\n\n  line 1   2 parts   404 x 72   phone 224 x 72 of 328\n\nout/index.html\n",
  });
  expect(await readFile(join(cwd, "out/index.html"), "utf8")).toContain("<img ");
});

const crowd = Array.from({ length: 9 }, (_, i) =>
  Array.from({ length: i }, (_, j) => `p${j} -->|${"W".repeat(40)}| p${i}`),
)
  .flat()
  .join("\n");

test.each([
  ["E_SYNTAX", "a[Shop --> b"],
  ["E_UNSUPPORTED", 'a["<img src=x>"] --> b'],
  ["E_LAYOUT", crowd],
])("%s is advice only without a marker", async (code, graph) => {
  const cwd = await folder({
    "a.md": `~~~mermaid\nflowchart LR\n${graph}\n~~~\n`,
    "b.md": `~~~mermaid\nflowchart LR\n${graph}\n%%@relay 1\n~~~\n`,
  });
  for (const file of ["a.md", "b.md"]) {
    const args = ["check", file, "--width", "700", "--json"];
    const run = await relay(args, { cwd });
    const marked = file === "b.md";
    expect(run.code).toBe(marked ? 1 : 0);
    expect(run.stderr).toBe("");
    expect(JSON.parse(run.stdout)).toEqual({
      ok: true,
      passed: !marked,
      file,
      version: 1,
      phoneWidth: 328,
      skipped: marked
        ? []
        : [
            expect.objectContaining({
              block: 1,
              line: 1,
              type: "flowchart",
              reason: expect.any(String),
              repair: expect.any(String),
            }),
          ],
      column: 700,
      valid: !marked,
      message: marked
        ? "Review the marked errors before publishing."
        : "Relay can’t draw the diagrams here. The warnings say why.",
      diagrams: [],
      parts: 0,
      findings: [expect.objectContaining({ code, severity: marked ? "error" : "warning" })],
    });
    const strict = await relay([...args, "--strict"], { cwd });
    expect(strict.code).toBe(1);
    expect(strict.stderr).toBe("");
    expect(JSON.parse(strict.stdout)).toEqual({ ...JSON.parse(run.stdout), passed: false });
  }
});

test("a step without a marker remains an error", async () => {
  const cwd = await folder({
    "step.md": '~~~mermaid\nflowchart LR\na --> b\n%%@step one "One"\n~~~\n',
  });
  expect(await relay(["check", "step.md"], { cwd })).toEqual({
    code: 1,
    stderr: "",
    stdout:
      "step.md: Review the marked errors before publishing.\n\nstep.md:4 error E_SYNTAX Relay command without a marker.\n  Insert %%@relay 1 before the commands.\n",
  });
});
