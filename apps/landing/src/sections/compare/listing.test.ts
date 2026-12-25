import { expect, it } from "vitest";
import { countThrough, listInOrder } from "./listing";

it("keeps the file's order, with neighboring lines for the same reader together", () => {
  const markdown = [
    "```mermaid",
    "sequenceDiagram",
    "  %%@relay 1",
    '  %%@step pay "Pay"',
    "",
    "  shop->>bank: Pay",
    "  bank-->>shop: Paid",
    "```",
  ].join("\n");
  expect(listInOrder(markdown)).toEqual([
    { reader: "mermaid", lines: ["sequenceDiagram"] },
    {
      reader: "relay",
      lines: [
        { command: "  %%@relay", rest: " 1" },
        { command: "  %%@step", rest: ' pay "Pay"' },
      ],
    },
    { reader: "mermaid", lines: ["  shop->>bank: Pay", "  bank-->>shop: Paid"] },
  ]);
});

it("folds a listing where a step starts, and refuses one with no step left to fold", () => {
  const commands = [
    { command: "%%@relay", rest: " 1" },
    { command: "%%@step", rest: ' pay "Pay"' },
    { command: "%%@send", rest: " shop -> bank" },
    { command: "%%@step", rest: ' paid "Paid"' },
  ];
  expect(countThrough(1, commands)).toBe(3);
  expect(() => countThrough(2, commands)).toThrow(
    "The listing has 2 steps, so none can be folded.",
  );
});
