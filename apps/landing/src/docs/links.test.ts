import { expect, it } from "vitest";
import { siteLink } from "./links";

it.each([
  ["publish.md", "docs/render.md", "/docs/publish/"],
  ["publish.md#a-markdown-build", "docs/render.md", "/docs/publish/#a-markdown-build"],
  ["../Language.md#shapes", "docs/author-guide.md", "/docs/language/#shapes"],
  ["docs/author-guide.md#shapes", "Language.md", "/docs/author-guide/#shapes"],
  ["/docs/colors.md", "docs/render.md", "/docs/colors/"],
])("leads %s in %s to the published page", (href, from, address) => {
  expect(siteLink(href, from)).toBe(address);
});

it.each([
  ["../DESIGN.md#color", "https://github.com/steamfield/relay/blob/main/DESIGN.md#color"],
  ["../LICENSE", "https://github.com/steamfield/relay/blob/main/LICENSE"],
  ["../Examples/", "https://github.com/steamfield/relay/tree/main/Examples"],
  ["./", "https://github.com/steamfield/relay/tree/main/docs"],
  ["../", "https://github.com/steamfield/relay/tree/main"],
])("leads %s to GitHub, because it isn't a docs page", (href, address) => {
  expect(siteLink(href, "docs/limits.md")).toBe(address);
});

it.each(["#shapes", "https://mermaid.js.org/#x", "mailto:someone@example.com"])(
  "leaves %s alone",
  (href) => {
    expect(siteLink(href, "docs/limits.md")).toBe(href);
  },
);

it("refuses a link that leaves the repository", () => {
  expect(() => siteLink("../../decks/README.md", "docs/limits.md")).toThrow(
    "docs/limits.md links to ../../decks/README.md, which is outside the repository.",
  );
});

it("refuses a docs file that isn't published", () => {
  expect(() => siteLink("draft.md#later", "docs/limits.md")).toThrow(
    "docs/limits.md links to draft.md#later, but docs/draft.md isn't published.",
  );
});
