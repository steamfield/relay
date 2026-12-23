/** The page works without scripts and for people using assistive technology. */
import AxeBuilder from "@axe-core/playwright";
import { caption, captions, hero, tour } from "./support/diagram";
import {
  answer,
  charge,
  choice,
  compare,
  expectComparison,
  expectLegend,
  expectPlainFlowchart,
  expectPlainSequence,
  expectStripe,
  openStripe,
  shop,
  start,
} from "./support/examples";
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

  test(`the new drawings have no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await openStripe(page);
    await expectStripe(page);
    await expectLegend(page);
    for (const section of [start(page), compare(page)]) await choice(section, "Sequence").check();
    await expectPlainSequence(start(page));

    for (const name of ["Relay", "Mermaid"] as const) {
      await choice(compare(page), name).check();
      await expectComparison(compare(page), name);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(
        violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
        name,
      ).toEqual([]);
    }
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

  test("Stripe shows its drawing, source and both steps in words", async ({ page }) => {
    await page.goto("/");
    await expectStripe(page);
    const steps = shop(page).getByRole("listitem").getByRole("strong");
    await expect(steps).toHaveText([charge, answer]);
    for (const step of await steps.all()) await expect(step).toBeVisible();
    const source = shop(page).getByRole("code").filter({ hasText: "sequenceDiagram" });
    await expect(source).toBeVisible();
    await expect(source).toContainText("shop.stripe");
    await expect(source).toContainText("Charge $42");
  });

  test("both pasted examples, both sequence drawings and the color key are readable without switches", async ({
    page,
  }) => {
    await page.goto("/");
    await expectPlainFlowchart(start(page));
    await expectPlainSequence(start(page));
    await expectComparison(compare(page), "Mermaid");
    await expectComparison(compare(page), "Relay");
    for (const section of [start(page), compare(page)])
      await expect(section.getByRole("radio")).toHaveCount(0);
    await expectLegend(page);
    const editor = page.getByRole("region", { name: "The source of checkout.md" });
    await expect(editor).toContainText(/%%@legend .*"Handles card details"/);
  });
});
