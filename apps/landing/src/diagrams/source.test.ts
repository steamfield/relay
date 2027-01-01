import { expect, it } from "vitest";
import checkout from "./checkout.md?raw";
import colored from "./checkout-colors.md?raw";
import { blocksOf, diagramsIn, splitCommand } from "./source";

it.each([
  {
    line: '  %%@step paid "The order closes"',
    command: "  %%@step",
    rest: ' paid "The order closes"',
  },
  { line: "%%@then", command: "%%@then", rest: "" },
])("splits $line into the command and the rest, losing nothing", ({ line, command, rest }) => {
  expect(splitCommand(line)).toEqual({ command, rest });
});

it.each(["  %% an ordinary comment", "  shop[Shop] ==> orders[Orders]"])(
  "leaves %s, which Mermaid reads or skips, alone",
  (line) => {
    expect(splitCommand(line)).toBeUndefined();
  },
);

it("keeps the colored checkout the same as the checkout, apart from its color, legend and words", () => {
  const color = /^ {2}(?:class payments,bank card|classDef card .*|%%@legend card ".*")$/;
  const words = /^[A-Z].*\.\n\n?/gm;
  expect(colored.match(words)).toHaveLength(2);
  const lines = colored.replace(words, "").split("\n");
  expect(lines.filter((line) => color.test(line))).toHaveLength(3);
  expect(
    lines
      .filter((line) => !color.test(line))
      .join("\n")
      .trimEnd(),
  ).toBe(checkout.trimEnd());
});

it("lists what a page shows of a file in order, without reading words inside a diagram", () => {
  const diagram = "```mermaid\nflowchart LR\nshop --> bank\n```";
  expect(blocksOf(`# Shop\n\nIt sells.\n\n${diagram}\n\nIt charges.\n\n${diagram}\n`)).toEqual([
    { kind: "heading", text: "Shop" },
    { kind: "paragraph", text: "It sells." },
    { kind: "diagram" },
    { kind: "paragraph", text: "It charges." },
    { kind: "diagram" },
  ]);
});

it("takes the diagrams out of a file with their fences, and leaves its words", () => {
  const shop = "```mermaid\nflowchart LR\nshop --> bank\n```";
  const bank = "```mermaid\npie\n```";
  expect(diagramsIn(`# Shop\n\n${shop}\n\n${bank}\n\nIt charges.\n`)).toBe(`${shop}\n\n${bank}`);
  expect(() => diagramsIn("# Shop\n")).toThrow("The example has no Mermaid block.");
});
