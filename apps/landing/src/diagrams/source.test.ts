import { expect, it } from "vitest";
import checkout from "./checkout.md?raw";
import colored from "./checkout-colors.md?raw";
import { splitCommand } from "./source";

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

it("keeps the colored checkout the same as the checkout, apart from its color and legend", () => {
  const color = /^ {2}(?:class payments,bank card|classDef card .*|%%@legend card ".*")$/;
  const lines = colored.split("\n");
  expect(lines.filter((line) => color.test(line))).toHaveLength(3);
  expect(lines.filter((line) => !color.test(line)).join("\n")).toBe(checkout);
});
