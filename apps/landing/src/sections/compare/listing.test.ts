import { expect, it } from "vitest";
import { listInOrder } from "./listing";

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
