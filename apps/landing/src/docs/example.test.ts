import { expect, it } from "vitest";
import { fileOf, isExample } from "./example";

it.each([
  ["mermaid", "pie", true],
  ["markdown", "# Shop\n\n```mermaid\npie\n```", true],
  ["markdown", "- One\n\n  ````mermaid\n  pie\n  ````", true],
  ["markdown", "# Shop\n\n~~~mermaid\npie\n~~~", true],
  ["markdown", "# Shop\n\n``` mermaid\npie\n```", true],
  ["markdown", "# Shop\n\nIt has no mermaid.", false],
  ["js", "const text = `\n```mermaid\npie\n```\n`", false],
  ["sh", "npm ci", false],
])("tells whether %s code is a Relay example: %j", (language, text, expected) => {
  expect(isExample(language, text)).toBe(expected);
});

it("puts a diagram's lines in a fence, and leaves a file as it is", () => {
  expect(fileOf("mermaid", "pie")).toEqual({ markdown: "```mermaid\npie\n```", linesBefore: 1 });
  expect(fileOf("markdown", "# Shop")).toEqual({ markdown: "# Shop", linesBefore: 0 });
});
