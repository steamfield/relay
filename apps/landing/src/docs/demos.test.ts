import { expect, it } from "vitest";
import { demoOf, splitAtDemo } from "./demos";

it("puts a guide's demo where its comment stands", () => {
  expect(splitAtDemo("<p>a</p><!-- demo: colors --><p>b</p>", "colors")).toEqual({
    before: "<p>a</p>",
    after: "<p>b</p>",
  });
  expect(demoOf("colors")).toBe("colors");
});

it("leaves a guide without a demo whole", () => {
  expect(splitAtDemo("<p>a</p><!-- a note -->", "publish")).toEqual({
    before: "<p>a</p><!-- a note -->",
    after: "",
  });
  expect(demoOf("toString")).toBeUndefined();
});

it.each([
  ["no comment", "<p>a</p>", "colors", /"colors" guide needs one .* it has 0/],
  ["two comments", "<!-- demo: colors --><!-- demo: colors -->", "colors", /it has 2/],
  ["another demo's name", "<!-- demo: reader -->", "colors", /asks for the demo "reader"/],
  ["a comment nobody lists", "<!-- demo: colors -->", "publish", /lists none/],
])("refuses %s and names the guide", (_, html, page, message) => {
  expect(() => splitAtDemo(html, page)).toThrow(message);
});
