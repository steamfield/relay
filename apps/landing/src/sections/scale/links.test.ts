import { expect, it } from "vitest";
import { publish } from "../../diagrams/publish";
import shop from "../../diagrams/shop.md?raw";
import { readLinkEnds } from "./links";

const repeated = `\`\`\`mermaid
flowchart LR
  web-app e1@--> api
  web-app --> api
  api --> web-app
  %%@relay 1
  %%@view shop "Shop"
\`\`\`

\`\`\`mermaid
flowchart LR
  web-app --> check
  %%@relay 1
  %%@view shop.api
\`\`\``;

it("finds the parts of named and repeated links in every view", async () => {
  const { html } = await publish(repeated, { id: "links" });
  const index = /data-relay-index>(.*?)<\/script>/s.exec(html)?.[1] ?? "";
  const ends = readLinkEnds(index);
  const [outer, inner] = [...ends.values()].map((links) => Object.fromEntries(links));
  expect(outer).toEqual({
    e1: ["web-app", "api"],
    "web-app>api#2": ["web-app", "api"],
    "api>web-app": ["api", "web-app"],
  });
  expect(inner).toEqual({ "web-app>check": ["web-app", "check"] });
});

it("leaves a sequence out, so pointing at one of its participants fades nothing", async () => {
  const { html, times } = await publish(shop, { id: "shop" });
  const ends = readLinkEnds(/data-relay-index>(.*?)<\/script>/s.exec(html)?.[1] ?? "");
  const sequence = /<figure[^>]*data-type="sequence"[^>]*>/.exec(html)?.[0] ?? "";
  const id = /id="([^"]+)"/.exec(sequence)?.[1] ?? "";
  expect(id).not.toBe("");
  expect(ends.has(id)).toBe(false);
  expect(ends.size).toBe(Object.keys(times).length - 1);
});
