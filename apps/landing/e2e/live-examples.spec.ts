/** The examples in the docs: their source is there to edit, and the drawing follows. */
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
  await expect(file(page)).toBeEditable();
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
  await expect(reset).toBeHidden();
  await replace(page, "lab[Repair lab]", "lab[Repair lab] --> parts[(Parts)]");
  await expect.poll(() => parts(page)).toEqual(["desk", "lab", "parts"]);
  await reset.click();
  await expect(file(page)).toHaveValue(original);
  await expect.poll(() => parts(page)).toEqual(["desk", "lab"]);
  await expect(reset).toBeHidden();
  await expect(file(page)).toBeFocused();
  expect(await pastTheEdge(page)).toBe(0);
});

test("a mistake is named by the line the reader sees, and the last drawing stays", async ({
  page,
}) => {
  await edit(page);
  await replace(page, '%%@send desk -> lab "Quote?"', '%%@send desk -> lap "Quote?"');
  await expect(article(page).getByText(/^Line 6: Unknown node lap\./)).toBeVisible();
  await expect(article(page).locator('[data-mark="error"]')).toHaveText(/desk -> lap/);
  await expect(article(page).locator(".relay-figure [data-node]:visible")).toHaveText([
    /Help desk/,
    /Repair lab/,
  ]);
});

test("the source is all there to read, and the compiler waits until a reader enters it", {
  tag: "@desktop",
}, async ({ page }) => {
  const compilers: string[] = [];
  page.on("request", (request) => {
    if (/\/_astro\/prepare[^/]*\.js$/.test(request.url())) compilers.push(request.url());
  });
  await edit(page, "/docs/author-guide/");
  await expect(article(page).getByRole("group", { name: "Playback" }).first()).toBeVisible();
  const cut = await article(page)
    .locator("[data-docs-editor] [data-file-scroll]")
    .evaluateAll((all) => all.filter((box) => box.scrollHeight > box.clientHeight + 1).length);
  expect(cut).toBe(0);
  expect(compilers).toEqual([]);
  await file(page).focus();
  await expect.poll(() => compilers.length).toBe(1);
});

test("the published drawing plays until an edit replaces it", { tag: "@desktop" }, async ({
  page,
}) => {
  await edit(page);
  await file(page).focus();
  await article(page).getByRole("button", { name: "Play from start" }).first().click();
  await expect(article(page).getByRole("button", { name: "Pause" }).first()).toBeVisible();
  await expect(article(page).locator(".docs-live-stage")).toHaveCount(0);
  await replace(page, "Repair lab", "Paint shop");
  await expect(article(page).locator(".docs-live-stage")).toContainText("Paint shop");
});

test("Playground opens what the reader wrote", { tag: "@desktop" }, async ({ page }) => {
  await edit(page);
  const open = article(page)
    .locator("[data-docs-editor]")
    .first()
    .getByRole("link", { name: "Open in Playground" });
  await expect(open).toHaveAttribute("href", /\/playground\/#playground\/v1\//);
  const before = await open.getAttribute("href");
  await replace(page, "Repair lab", "Paint shop");
  await expect(open).not.toHaveAttribute("href", before ?? "");
  const playground = await openedBy(page, open);
  await expect(
    playground.locator("[data-node]:visible").filter({ hasText: "Paint shop" }),
  ).toBeVisible();
});

test("a drawing edited before the page's players arrive leaves the others playing", {
  tag: "@desktop",
}, async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let asked = 0;
  await page.route(/\/_astro\/sequence[^/]*\.js$/, async (route) => {
    asked++;
    await held;
    await route.continue();
  });
  await edit(page, "/docs/author-guide/");
  await expect.poll(() => asked).toBeGreaterThan(0);
  await replace(page, "app[Checkout]", "app[Basket]");
  // Longer than the pause before an edit is drawn, so it is waiting for the players too.
  await page.waitForTimeout(1500);
  release();
  await expect(article(page).locator(".docs-live-stage")).toHaveCount(1);
  await expect(article(page).getByRole("group", { name: "Playback" }).nth(2)).toBeVisible();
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
  "when the compiler doesn't load, an edit says so and the drawing stays",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.goto("/docs/getting-started/");
    await expect(article(page).getByRole("group", { name: "Playback" }).first()).toBeVisible();
    await page.route(/\/_astro\/.*\.js$/, (route) => route.abort());
    await replace(page, "Repair lab", "Paint shop");
    await expect(article(page).getByText(/^The compiler didn’t load/)).toBeVisible();
    await expect(article(page).locator(".relay-figure").first()).toBeVisible();
  },
);
