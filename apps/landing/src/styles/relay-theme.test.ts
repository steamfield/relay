import { expect, it } from "vitest";
import { followPageTheme, paintFromVariables } from "./relay-theme";

it("makes each dark block follow the page's class and leaves other rules alone", () => {
  const css =
    ".a { color: red }\n@media(prefers-color-scheme:dark){ .a { color: blue } .b { top: 0 } }\n.c { left: 0 }";
  expect(followPageTheme(css)).toBe(
    ".a { color: red }\n" +
      "@media (prefers-color-scheme: dark) { :root:not(.light) {  .a { color: blue } .b { top: 0 }  } }\n" +
      ".dark {  .a { color: blue } .b { top: 0 }  }" +
      "\n.c { left: 0 }",
  );
});

it("colors a drawing from the variables in both themes", () => {
  const figure =
    "@media (prefers-color-scheme: dark) {\n  svg [data-fill=store] {fill: var(--relay-store)}\n.a { top: 0 }\n}\n";
  expect(paintFromVariables(figure)).toBe(
    "@media (prefers-color-scheme: dark) {\n.a { top: 0 }\n}\n" +
      "  svg [data-fill=store] {fill: var(--relay-store)}\n",
  );
});

it("refuses a stylesheet it can't read to the end", () => {
  expect(() => followPageTheme("@media (prefers-color-scheme: dark) { .a {")).toThrow(
    "never closes",
  );
});
