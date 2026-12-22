/** The theme button changes the page and everything drawn on it. */
import { expect, test } from "./support/test";

test("the theme button recolors the diagrams with the page and is remembered", {
  tag: "@desktop",
}, async ({ page }) => {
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
