import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { writeSearchIndex } from "./search-index";

test("a site without docs pages stops the build and says where they should be", async () => {
  const site = mkdtempSync(join(tmpdir(), "relay-search-"));
  onTestFinished(() => rmSync(site, { recursive: true, force: true }));
  await expect(writeSearchIndex(site)).rejects.toThrow(
    `The search index ${site}/pagefind couldn't be written: no page matches ${site}/docs/*/index.html.`,
  );
});
