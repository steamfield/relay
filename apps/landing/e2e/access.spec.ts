/** The page works in both themes, without scripts, and for people using assistive technology. */
import AxeBuilder from "@axe-core/playwright";
import { caption, captions, hero, tour } from "./support/diagram";
import { expect, test } from "./support/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(caption(tour(page), captions.paid)).toBeAttached();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });
}

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("the theme button recolors the diagrams with the page and is remembered", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const colors = () =>
      page.evaluate(() => {
        const fill = (selector: string) =>
          getComputedStyle(document.querySelector(`[data-hero] ${selector}`) as Element).fill;
        return {
          page: getComputedStyle(document.body).backgroundColor,
          part: fill('[data-node="shop"] .face'),
          text: fill('[data-node="shop"] text'),
        };
      });
    const light = {
      page: "rgb(255, 255, 255)",
      part: "rgb(255, 255, 255)",
      text: "rgb(18, 24, 22)",
    };
    const dark = { page: "rgb(20, 27, 25)", part: "rgb(27, 40, 36)", text: "rgb(237, 243, 240)" };
    await expect.poll(colors).toEqual(light);
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect.poll(colors).toEqual(dark);
    await page.reload();
    await expect.poll(colors).toEqual(dark);
    // The reader's choice also wins over a system set to dark.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect.poll(colors).toEqual(light);
  });

  test("the playground link opens a working playground", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Open the playground" }).first().click();
    await expect(page).toHaveTitle(/playground/i);
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the text, the drawings and the story in words are all there", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const diagram of [hero(page), tour(page)]) {
      await expect(diagram.locator(".relay-map svg:visible")).toHaveCount(2);
      await expect(diagram.getByText(captions.timeout)).toBeVisible();
      await expect(diagram.getByText(captions.queued).first()).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Watch again" })).toBeHidden();
  });
});
