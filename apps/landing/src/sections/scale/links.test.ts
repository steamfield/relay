import { decodeIndex } from "@steamfield/relay/payload";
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

it("reads flowcharts only, so pointing at a participant, a state, a table, a class or a chart fades nothing", async () => {
  const { html } = await publish(shop, { id: "shop" });
  const index = /data-relay-index>(.*?)<\/script>/s.exec(html)?.[1] ?? "";
  const read = decodeIndex(index);
  if (!read.ok) throw new Error("The shop's index can't be read.");
  const ends = readLinkEnds(index);
  const left = read.value.views.filter(({ figureId }) => !ends.has(figureId));
  expect(left.map(({ path }) => path)).toEqual([
    "shop.orders.http",
    "shop.orders.writer",
    "shop.orders.db",
    "shop.stripe",
    "shop.reporting.dashboards",
  ]);
});
