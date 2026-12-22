import { expect, it } from "vitest";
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
