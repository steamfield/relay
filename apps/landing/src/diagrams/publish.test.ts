import { expect, it } from "vitest";
import { publish, publishAll } from "./publish";

const chain = `\`\`\`mermaid
flowchart LR
  app --> api --> queue --> worker --> store
  %%@relay 1
\`\`\``;

it("refuses a drawing that had to turn, only where the page says it must fit", async () => {
  const narrow = { id: "chain", width: 480 };
  await expect(publish(chain, { ...narrow, mustFit: true })).rejects.toThrow(
    /^The "chain" diagram doesn't fit its column\. Line \d+: /,
  );
  expect((await publish(chain, narrow)).html).toContain("worker");
  expect((await publish(chain, { id: "chain", mustFit: true })).html).toContain("worker");
});

it("refuses a plain flowchart that had to turn too", async () => {
  const plain = chain.replace("  %%@relay 1\n", "");
  await expect(
    publish(plain, { id: "plain", width: 480, plain: true, mustFit: true }),
  ).rejects.toThrow('The "plain" diagram doesn\'t fit its column.');
});

it("refuses a site's colors that are hard to read", async () => {
  const pale = { light: { ink: "#dddddd" }, dark: { ink: "#eeeeee" } };
  await expect(publish(chain, { id: "pale", colors: pale })).rejects.toThrow(
    /^The "pale" diagram has a problem with its colors\. In light mode, ink #dddddd /,
  );
});

it("publishes both diagrams in order and refuses a second drawing that does not fit", async () => {
  const first = "```mermaid\nflowchart LR\n  Shop\n```";
  // Plain flowcharts get no fit warning, so the build has to check the second drawing itself.
  const markdown = `${first}\n\n${chain.replace("  %%@relay 1\n", "")}`;
  const options = { id: "pair", width: 480, plain: true };
  const diagrams = await publishAll(markdown, options);
  expect(diagrams).toMatchObject([
    { html: expect.stringContaining("Shop") },
    { html: expect.stringContaining("worker") },
  ]);
  expect((await publish(markdown, options)).html).toContain("Shop");
  await expect(publishAll(markdown, { ...options, mustFit: true })).rejects.toThrow(
    'The "pair" diagram doesn\'t fit its column.',
  );
});
