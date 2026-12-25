/** Every section still shows its finished state when a script it needs doesn't arrive. */
// The browser logs the blocked download as an error, which the shared `test` would refuse.
import { expect, test } from "@playwright/test";
import { caption, captions, hero, tour, viewTitle } from "./support/diagram";
import { shop } from "./support/examples";

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("the large system's drawing shows without its section's script", async ({ page }) => {
    const script = /\/Scale\.astro.*\.js$/;
    await page.route(script, (route) => route.abort());
    const blocked = page.waitForEvent("requestfailed", (request) => script.test(request.url()));
    await page.goto("/");
    await blocked;
    const drawing = shop(page).locator(".relay-map svg:visible").first();
    await expect(drawing).toHaveCSS("opacity", "0");
    // The stylesheet waits four seconds for the script before it shows the drawing itself.
    await expect(drawing).toHaveCSS("opacity", "1", { timeout: 10_000 });
  });

  test("the comparison's listing shows every line without its section's script", async ({
    page,
  }) => {
    const script = /\/Compare\.astro.*\.js$/;
    await page.route(script, (route) => route.abort());
    const blocked = page.waitForEvent("requestfailed", (request) => script.test(request.url()));
    await page.goto("/");
    await blocked;
    const section = page.locator("[data-compare]");
    await expect(section.getByText('%%@state mail done "Sent"', { exact: true })).toBeVisible();
    await expect(section.getByRole("button", { name: /^Show/ })).toHaveCount(0);
  });

  test("every section is finished and usable without the animations", async ({ page }) => {
    await page.route(/\/_astro\/gsap[^/]*\.js$/, (route) => route.abort());
    await page.goto("/");
    await expect(caption(hero(page), captions.paid)).toBeVisible();
    await expect(caption(tour(page), captions.paid)).toBeVisible();
    await page.getByRole("radio", { name: "Write it yourself" }).check();
    for (const diagram of ["[data-hero]", "[data-scale-diagram]", "[data-write-stage]"])
      await expect(page.locator(`${diagram} .relay-map svg:visible`)).toHaveCSS("opacity", "1");
    await expect(page.getByRole("radio", { name: "Relay", exact: true })).toBeChecked();
    await expect(page.getByRole("img", { name: /^The same system after an order/ })).toBeVisible();
    const file = page.getByRole("textbox", { name: "checkout.md" });
    await expect(file).toHaveValue(/%%@state mail done "Sent"/);
    await expect(file).toBeEditable();
    await expect(page.getByRole("button", { name: "Watch again" })).toHaveCount(0);
  });
});

test("without the plan's script, its tasks still open the views inside the shop", async ({
  page,
}) => {
  await page.route(/\/_astro\/gantt[^/]*\.js$/, (route) => route.abort());
  const blocked = page.waitForEvent("requestfailed", (request) => /gantt/.test(request.url()));
  await page.goto("/#scale-title");
  await blocked;
  const plan = page.locator("[data-scale-plan]");
  await expect(plan.locator("[data-relay-active]")).toBeVisible();
  for (const [task, title] of [
    ["retries", "Orders"],
    ["checkout", "Website"],
    ["retries", "Orders"],
  ] as const) {
    await plan.locator(`svg:visible a[data-task="${task}"]`).click();
    await expect(viewTitle(shop(page))).toHaveText(title);
    await expect(viewTitle(shop(page))).toBeInViewport();
  }
  await page.goBack();
  await expect(viewTitle(shop(page))).toHaveText("Website");
});
