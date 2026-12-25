import { expect, it } from "vitest";
import { printColors, withChange } from "./choice";

it("gives the other theme the color it shows when only one theme changes", () => {
  const colors = withChange({}, { mode: "dark", role: "store", value: " teal " }, "#abcdef");
  expect(colors).toEqual({ light: { store: "#abcdef" }, dark: { store: "teal" } });
});

it("keeps the other theme's own color", () => {
  const before = { light: { store: "gold" }, dark: { store: "navy" } };
  const after = withChange(before, { mode: "light", role: "store", value: "tan" }, "#abcdef");
  expect(after).toEqual({ light: { store: "tan" }, dark: { store: "navy" } });
  expect(before.light.store).toBe("gold");
});

it("writes the object the way the guide does, and an empty one without themes", () => {
  expect(printColors({ light: { store: "tan" }, dark: { store: "navy" } })).toBe(
    "const colors = {\n  light: {\n    store: 'tan',\n  },\n  dark: {\n    store: 'navy',\n  },\n}",
  );
  expect(printColors({})).toBe("const colors = {}");
});
