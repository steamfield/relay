/** The end of the page sends the reader to the playground. */
import { expect, test } from "./support/test";

test("the last button opens the playground", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Try it with your own diagram" })
    .getByRole("link", { name: "Open the playground" })
    .click();
  await expect(page).toHaveURL(/\/playground\/#playground$/);
  await expect(page).toHaveTitle(/playground/i);
});
