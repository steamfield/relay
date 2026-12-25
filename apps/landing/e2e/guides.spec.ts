/** The guides about using Relay each have a drawing that is what the text around it says it is. */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { DEMO_TIMEOUT } from "./support/diagram";
import { expect, test } from "./support/test";

const FENCE = /^```mermaid\n([\s\S]*?)^```$/m;
const VSCODE_EXAMPLE = new URL("../../vscode/src/host.mjs", import.meta.url);

const article = (page: Page) => page.getByRole("article");
const visibleParts = (page: Page) => article(page).locator("[data-node]:visible");

/** The first diagram in the Markdown the site hands out, which is what GitHub and npm show. */
function firstDiagram(markdown: string): string {
  const source = FENCE.exec(markdown)?.[1];
  if (!source) throw new Error("The guide has no mermaid fence.");
  return source;
}

for (const { id, parts, caption } of [
  { id: "publish", parts: ["Checkout", "Orders API"], caption: "Checkout submits the order" },
  { id: "render", parts: ["Checkout", "Orders API"], caption: "Checkout submits the order" },
  { id: "vscode", parts: ["App", "Worker"], caption: "The worker receives a job" },
])
  test(`the ${id} guide has a drawing to play and to edit`, async ({ page }) => {
    await page.goto(`/docs/${id}/`);
    await expect(visibleParts(page)).toContainText(parts);
    await article(page).getByRole("button", { name: "Play from start" }).click();
    await expect(article(page).getByText("Complete · Step 1 of 1")).toBeVisible({
      timeout: DEMO_TIMEOUT,
    });
    await expect(article(page).getByRole("heading", { name: caption }).first()).toBeVisible();
    await expect(article(page).getByRole("button", { name: "Edit", exact: true })).toHaveCount(1);
  });

for (const id of ["publish", "render"])
  test(`the ${id} guide draws the source its code has`, { tag: "@desktop" }, async ({
    request,
  }) => {
    const markdown = await (await request.get(`/docs/${id}.md`)).text();
    const code = /^```js run\n([\s\S]*?)^```$/m.exec(markdown)?.[1];
    expect(code).toContain(firstDiagram(markdown).trimEnd());
  });

test("the VS Code guide shows the diagram the extension inserts", { tag: "@desktop" }, async ({
  request,
}) => {
  const lines = firstDiagram(await (await request.get("/docs/vscode.md")).text()).trimEnd();
  const extension = await readFile(VSCODE_EXAMPLE, "utf8");
  const inserted = /'```mermaid',\n([\s\S]*?)\n {2}'```'/.exec(extension)?.[1];
  expect(inserted?.split("\n").map((line) => line.trim().slice(1, -2))).toEqual(lines.split("\n"));
});

test("the two edits the VS Code guide suggests do what it says", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.goto("/docs/vscode/");
  await article(page).getByRole("button", { name: "Edit", exact: true }).click();
  const file = article(page).getByRole("textbox");
  const original = await file.inputValue();
  await file.fill(original.replace("[Worker]", "[Printer]"));
  await expect(visibleParts(page)).toContainText(["App", "Printer"]);
  await file.fill(original.replace("state worker", "state printer"));
  await expect(
    article(page).getByText(/Unknown node printer\..*Use one of: app, worker\./),
  ).toBeVisible();
});
