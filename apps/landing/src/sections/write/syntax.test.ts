import { expect, it } from "vitest";
import { tokensOf } from "./syntax";

it.each([
  { line: '  %%@step paid "The order closes"', pieces: ["  %%@step", ' paid "The order closes"'] },
  { line: "%%@then", pieces: ["%%@then", ""] },
  { line: "  %% an ordinary comment", pieces: ["  %% an ordinary comment"] },
  { line: "  shop[Shop] ==> orders[Orders]", pieces: ["  shop[Shop] ==> orders[Orders]"] },
])("splits $line into the command and the rest, losing nothing", ({ line, pieces }) => {
  expect(tokensOf(line).map(({ text }) => text)).toEqual(pieces);
});
