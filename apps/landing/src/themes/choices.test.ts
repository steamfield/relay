import { expect, it } from "vitest";
import { type Choice, printTheme, themeOption, untouched } from "./choices";

const press = { corners: "square", line: "heavy", links: "heavy", font: "bitter" } as const;
const start: Choice = untouched("press", press, "flowchart");

it("passes a theme by its name while nothing in it is changed", () => {
  expect(themeOption(start)).toBe("press");
  expect(printTheme(start)).toBe("theme: 'press',");
});

it("passes only what differs from the theme", () => {
  const changed: Choice = { ...start, details: { ...press, corners: "small", font: "rubik" } };
  expect(themeOption(changed)).toEqual({ from: "press", corners: "small", font: "rubik" });
  expect(printTheme(changed)).toBe(
    "theme: {\n  from: 'press',\n  corners: 'small',\n  font: 'rubik',\n},",
  );
});

it("goes back to the name when a detail is set to what the theme has", () => {
  const back: Choice = { ...start, details: { ...press, corners: "square" } };
  expect(themeOption(back)).toBe("press");
});
