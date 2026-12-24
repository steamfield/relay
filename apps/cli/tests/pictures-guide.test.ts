import { expect, test } from "vitest";
import { relay } from "./helpers/cli";

test("relay guide gives an author a Mermaid example of each picture", async () => {
  const { stdout, ...status } = await relay(["guide"]);
  expect(status).toEqual({ code: 0, stderr: "" });
  const examples = [...stdout.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
  for (const header of ["pie", "xychart", "mindmap", "timeline", "gitGraph"])
    expect(examples).toContainEqual(expect.stringMatching(new RegExp(`^\\s*${header}\\b`, "im")));
});

test("the printed skill tells an agent when a chart fits better than a flowchart", async () => {
  const { stdout, ...status } = await relay(["skill", "install", "--print"]);
  expect(status).toEqual({ code: 0, stderr: "" });
  const advice = stdout
    .split(/\n\s*\n/)
    .filter((paragraph) => /\b(?:pie|xy|xychart|charts?)\b/i.test(paragraph));
  expect(advice).toContainEqual(
    expect.stringMatching(
      /\b(?:numbers?|values?|data|shares?|proportions?|percentages?|trends?|totals?|compare|over time|parts of a whole)\b/i,
    ),
  );
});
