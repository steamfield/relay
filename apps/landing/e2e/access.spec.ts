/** The page works without scripts and for people using assistive technology. */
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
