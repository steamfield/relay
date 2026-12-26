import { expect, it } from "vitest";
import { publish } from "./publish";
import { stillOf } from "./still";

const nested = `\`\`\`mermaid
flowchart LR
  shop[Shop] --> bank[Bank]
  %%@relay 1
  %%@view town "Town"
\`\`\`

\`\`\`mermaid
flowchart LR
  till[Till] --> safe[Safe]
  %%@relay 1
  %%@view town.shop
\`\`\``;

const layoutsIn = (html: string) =>
  [...html.matchAll(/<svg[^>]*data-layout="(\w+)"/g)].map(([, layout]) => layout);

it("keeps a figure's own two drawings and leaves out the ones inside its parts", async () => {
  const { html } = await publish(nested, { id: "nested" });
  expect(layoutsIn(html)).toEqual(["wide", "compact", "wide", "compact"]);
  const { svgs, fit } = stillOf(html);
  expect(layoutsIn(svgs)).toEqual(["wide", "compact"]);
  expect(svgs).toMatch(/^<svg[\s\S]*<\/svg>$/);
  expect(svgs).toContain("Bank");
  expect(svgs).not.toContain("Safe");
  expect(fit).toMatch(/^\d+$/);
});

it("refuses a figure without a drawing", () => {
  expect(() => stillOf('<div class="relay-map" data-fit="480"></div>')).toThrow(
    "The figure for a still has no wide and compact drawing in it.",
  );
});

it("refuses a figure that doesn't say which column its wide drawing needs", async () => {
  const { html } = await publish(nested, { id: "unfit" });
  expect(() => stillOf(html.replaceAll(/ data-fit="\d+"/g, ""))).toThrow(
    "The figure for a still has no data-fit, the column its wide drawing needs.",
  );
});
