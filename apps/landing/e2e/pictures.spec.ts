/** The shop's dashboards show six months of orders, with the numbers available by keyboard or without scripts. */
import type { Page } from "@playwright/test";
import { jumpTo, viewTitle } from "./support/diagram";
import { shop } from "./support/examples";
import { expect, test } from "./support/test";

const figure = (page: Page) =>
  shop(page)
    .getByRole("figure")
    .filter({ has: page.getByRole("region", { name: "Orders a day", exact: true }) });
const numbers = (page: Page) => figure(page).getByText("See the numbers", { exact: true });

async function openDashboards(page: Page) {
  await page.goto("/");
  const demo = shop(page);
  await jumpTo(demo);
  for (const name of ["Reporting", "Dashboards"]) {
    const button = demo.getByRole("button", { name: `Explore ${name}`, exact: true });
    await expect(button).toBeVisible();
    await button.click();
    await expect(viewTitle(demo)).toHaveText(name);
  }
  await expect(figure(page).getByRole("region")).toBeVisible();
}

async function expectNumbers(page: Page) {
  const table = figure(page).getByRole("table");
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(table.getByRole("rowheader")).toHaveCount(6);
  await expect(table.getByRole("cell")).toHaveText(Array(12).fill(/\d/));
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 375, height: 812 },
]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`Dashboards shows orders, opens the numbers and returns twice at ${size.width} px in ${colorScheme}`, {
      tag: "@desktop",
    }, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openDashboards(page);
      const drawing = figure(page).locator('svg:visible [data-node="picture"]');
      await expect(drawing).toBeVisible();
      // Six months of bars and the goal's line, and a sample of each in the key.
      const bars = drawing.locator('rect[data-fill="own"]');
      await expect(bars).toHaveCount(7);
      await expect(drawing.locator('path[data-stroke="own"]')).toHaveCount(2);
      const fill = colorScheme === "dark" ? "rgb(77, 89, 184)" : "rgb(139, 157, 255)";
      await expect(bars.first()).toHaveCSS("fill", fill);

      const summary = numbers(page);
      await expect(summary).toBeVisible();
      await summary.scrollIntoViewIfNeeded();
      await expect(summary).toBeInViewport({ ratio: 1 });
      await figure(page).getByRole("region").focus();
      await page.keyboard.press("Tab");
      await expect(summary).toBeFocused();
      await page.keyboard.press("Enter");
      await expectNumbers(page);

      for (const name of ["Reporting", "Online shop"]) {
        await shop(page)
          .getByRole("button", { name: `Back to ${name}` })
          .click();
        await expect(viewTitle(shop(page))).toHaveText(name);
      }
    });
  }
}

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the shop's orders table opens below the chart", async ({ page }) => {
    await page.goto("/");
    await expect(figure(page).getByRole("region")).toBeVisible();
    await expect(figure(page).getByRole("table")).toBeHidden();
    await numbers(page).click();
    await expectNumbers(page);
  });
});

test("loading the page and opening Dashboards requests no Mermaid file", {
  tag: "@desktop",
}, async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/mermaid|diagram-xychart/i.test(request.url())) requests.push(request.url());
  });
  await openDashboards(page);
  await page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
  expect(requests).toEqual([]);
});
