/** Runs the listing with Relay itself after it, the way the site's build does. */
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { remarkRelay } from "@steamfield/relay/publish";
import { expect, it } from "vitest";
import { sourceListing } from "./listing";

const processor = await createMarkdownProcessor({
  remarkPlugins: [sourceListing, [remarkRelay, { plain: true }]],
  syntaxHighlight: false,
});

const fence = (body: string, info = "mermaid") => `\`\`\`${info}\n${body}\n\`\`\``;

const shop = 'flowchart LR\n  web[Website] --> orders[Orders]\n  %%@relay 1\n  %%@view shop "Shop"';
const inside = "flowchart LR\n  cart[Cart] --> pay[Payment]\n  %%@relay 1\n  %%@view shop.orders";
const plain = "flowchart LR\n  a[Till] --> b[Bank]";

/** What a page shows, in order: the text of each listing, and `drawing` for each figure. */
async function shown(...blocks: string[]): Promise<string[]> {
  const { code } = await processor.render(blocks.join("\n\n"));
  const parts = code.matchAll(
    /<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>|<section[^>]*data-relay-root[\s\S]*?<\/section>|<figure class="relay-figure"/g,
  );
  return [...parts].map(([, listing]) =>
    listing === undefined
      ? "drawing"
      : listing.replaceAll("&#x3C;", "<").replaceAll("&gt;", ">").trimEnd(),
  );
}

it("shows a diagram's own lines above its drawing", async () => {
  expect(await shown("Before.", fence(plain), "After.")).toEqual([plain, "drawing"]);
});

it("shows connected diagrams in one listing, with the fences that separate them", async () => {
  expect(await shown(fence(shop), fence(inside))).toEqual([
    `${fence(shop)}\n\n${fence(inside)}`,
    "drawing",
  ]);
});

it("gives neighbors that Relay draws separately a listing each", async () => {
  expect(await shown(fence(plain), fence(shop))).toEqual([plain, "drawing", shop, "drawing"]);
});

it("leaves the warning codes after `mermaid` out of the listing", async () => {
  expect(await shown(fence(plain, "mermaid W_IGNORED"))).toEqual([plain, "drawing"]);
});

it("shows a fence Relay doesn't draw once", async () => {
  const journey = "journey\n  title A day";
  expect(
    await shown(fence("E_REFERENCE There is no x.", "text E_REFERENCE"), fence(journey)),
  ).toEqual(["E_REFERENCE There is no x.", journey]);
});

it("finds a diagram inside a list", async () => {
  const item = fence(plain).replaceAll("\n", "\n  ");
  expect(await shown(`- ${item}`)).toEqual([plain, "drawing"]);
});

it("fails on a diagram with an error, with Relay's own message", async () => {
  await expect(shown(fence(`${shop}\n  %%@step pay "Pay"\n  %%@send web -> bank`))).rejects.toThrow(
    /bank/,
  );
});
