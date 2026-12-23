import { expect, it } from "vitest";
import { publish } from "./publish";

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
