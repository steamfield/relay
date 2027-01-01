/** The examples in the docs: a reader edits the source, and the drawing follows. */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import { pastTheEdge } from "./support/measure";
import { openedBy } from "./support/playground";
import { expect, test } from "./support/test";

const article = (page: Page) => page.getByRole("article");
const file = (page: Page) => article(page).getByRole("textbox").first();
const parts = (page: Page) =>
  article(page)
    .locator(".docs-live-stage [data-node]:visible")
    .evaluateAll((all) => all.map((part) => (part as SVGElement).dataset.node));

async function edit(page: Page, path = "/docs/getting-started/") {
  await page.goto(path);
  await article(page).getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(file(page)).toBeFocused();
}

async function replace(page: Page, from: string, to: string) {
  const text = await file(page).inputValue();
  expect(text).toContain(from);
  await file(page).fill(text.replace(from, to));
}

test("an edit changes the drawing, and Reset brings the example back", async ({ page }) => {
  await edit(page);
  const original = await file(page).inputValue();
  const reset = article(page).getByRole("button", { name: "Reset" });
  await expect(reset).toBeDisabled();
  await replace(page, "lab[Repair lab]", "lab[Repair lab] --> parts[(Parts)]");
  await expect.poll(() => parts(page)).toEqual(["desk", "lab", "parts"]);
  await reset.click();
  await expect(file(page)).toHaveValue(original);
  await expect.poll(() => parts(page)).toEqual(["desk", "lab"]);
  await expect(reset).toBeDisabled();
  expect(await pastTheEdge(page)).toBe(0);
});

test("a mistake is named by the line the reader sees, and the last drawing stays", async ({
  page,
}) => {
  await edit(page);
  await replace(page, '%%@send desk -> lab "Quote?"', '%%@send desk -> lap "Quote?"');
  await expect(article(page).getByText(/^Line 6: Unknown node lap\./)).toBeVisible();
  await expect(article(page).locator('[data-mark="error"]')).toHaveText(/desk -> lap/);
  expect(await parts(page)).toEqual(["desk", "lab"]);
});

test("Playground opens what the reader wrote", { tag: "@desktop" }, async ({ page }) => {
  await edit(page);
  const open = article(page).getByRole("link", { name: "Open in Playground" });
  await expect(open).toHaveAttribute("href", /\/playground\/#playground\/v1\//);
  const before = await open.getAttribute("href");
  await replace(page, "Repair lab", "Paint shop");
  await expect(open).not.toHaveAttribute("href", before ?? "");
  const playground = await openedBy(page, open);
  await expect(
    playground.locator("[data-node]:visible").filter({ hasText: "Paint shop" }),
  ).toBeVisible();
});

test("connected diagrams are edited together", { tag: "@desktop" }, async ({ page }) => {
  await edit(page, "/docs/large-systems/");
  await expect(file(page)).toHaveValue(/```mermaid[\s\S]*```\n\n```mermaid/);
  await replace(page, "web[Website]", "web[Storefront]");
  await expect(article(page).locator(".docs-live-stage [data-node='web']:visible")).toContainText(
    "Storefront",
  );
});

for (const colorScheme of ["light", "dark"] as const)
  test(`the editor has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await edit(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

// Chromium logs the blocked download as an error of its own.
unguarded(
  "when the compiler doesn't load, the listing and its drawing stay",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.goto("/docs/getting-started/");
    await expect(article(page).getByRole("group", { name: "Playback" }).first()).toBeVisible();
    await page.route(/\/_astro\/.*\.js$/, (route) => route.abort());
    await article(page).getByRole("button", { name: "Edit", exact: true }).first().click();
    await expect(article(page).getByRole("button", { name: /Didn’t load/ })).toBeVisible();
    await expect(article(page).getByRole("textbox")).toHaveCount(0);
    await expect(article(page).locator(".relay-figure").first()).toBeVisible();
  },
);
