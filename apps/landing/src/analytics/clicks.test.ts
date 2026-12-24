import { expect, it } from "vitest";
import { eventOf } from "./clicks";

type Parent = { tag: string; attributes?: Record<string, string>; inside?: Parent };

/**
 * An element as `eventOf` sees it. These tests run without a DOM, so this answers the three kinds of
 * selector it asks for: `tag`, `tag[attribute]` and `[attribute]`. The browser spec uses real ones.
 */
function element({ tag, attributes = {}, inside }: Parent): Element {
  const matches = (selector: string) => {
    const [, wantedTag, wantedAttribute] = /^([a-z]*)(?:\[([a-z-]+)\])?$/.exec(selector) ?? [];
    return (!wantedTag || wantedTag === tag) && (!wantedAttribute || wantedAttribute in attributes);
  };
  const self = {
    getAttribute: (name: string) => attributes[name] ?? null,
    closest: (selector: string): Element | null => {
      if (matches(selector)) return self as unknown as Element;
      return inside ? element(inside).closest(selector) : null;
    },
  };
  return self as unknown as Element;
}

const link = (href: string, inside?: Parent): Parent => ({
  tag: "a",
  attributes: { href },
  inside,
});

it.each([
  ["/playground/#playground", "playground_opened"],
  ["../../playground/", "playground_opened"],
  ["https://relay.steamfield.io/playground/", "playground_opened"],
  ["https://github.com/steamfield/relay", "repository_opened"],
  ["https://github.com/steamfield/relay/blob/main/LICENSE", "repository_opened"],
  ["https://www.npmjs.com/package/@steamfield/relay", "package_opened"],
])("counts a link to %s as %s", (href, name) => {
  expect(eventOf(element(link(href)), "/docs/render/")).toEqual({ name, surface: "docs" });
});

it.each([
  "/docs/playground/",
  "/playground-tips/",
  "https://elsewhere.example/playground/",
  "https://github.com/steamfield/relay-other",
  "https://github.com/steamfield",
  "https://www.npmjs.com/package/@steamfield/relay-other",
  "https://elsewhere.example/steamfield/relay",
  "mailto:someone@elsewhere.example",
  "https://[broken",
  "",
])("doesn't count a link to '%s'", (href) => {
  expect(eventOf(element(link(href)), "/")).toBeNull();
});

it("doesn't count a click outside a link or an install command", () => {
  expect(eventOf(element({ tag: "p", inside: { tag: "main" } }), "/")).toBeNull();
});

it("counts a click on what is inside a link or an install command", () => {
  const button: Parent = { tag: "button", attributes: { "data-copy-install": "" } };
  expect(eventOf(element({ tag: "svg", inside: button }), "/")).toEqual({
    name: "install_copied",
    surface: "landing",
  });
  expect(eventOf(element({ tag: "span", inside: link("/playground/") }), "/")).toEqual({
    name: "playground_opened",
    surface: "landing",
  });
});

it.each([
  ["header", "/docs/render/", "header"],
  ["footer", "/docs/render/", "footer"],
  ["main", "/docs/render/", "docs"],
  ["main", "/", "landing"],
])("says a link in the %s of %s is on the surface %s", (tag, path, surface) => {
  expect(eventOf(element(link("/playground/", { tag })), path)).toEqual({
    name: "playground_opened",
    surface,
  });
});
