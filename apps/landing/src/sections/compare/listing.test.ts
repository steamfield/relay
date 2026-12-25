import { expect, it } from "vitest";
import { foldAfter, listInOrder } from "./listing";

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
  const runs = listInOrder(
    [
      "```mermaid",
      "sequenceDiagram",
      '  %%@step pay "Pay"',
      "  shop->>bank: Pay",
      "  %%@state bank running",
      '  %%@step paid "Paid"',
      "  bank-->>shop: Paid",
      "```",
    ].join("\n"),
  );
  expect(foldAfter(1, runs).map(({ shown }) => shown)).toEqual([1, 1, 1, 1, 0]);
  expect(() => foldAfter(2, runs)).toThrow("The listing has 2 steps, so none can be folded.");
});
