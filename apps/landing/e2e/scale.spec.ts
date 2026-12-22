/** The large system prints in, shows what a part connects to, and opens two levels deep. */
import type { Locator, Page } from "@playwright/test";
import { jumpTo, viewTitle } from "./support/diagram";
import { heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

const URL = "/";

const scale = (page: Page) => page.locator("[data-scale-diagram]");
const drawing = (page: Page) => scale(page).locator(".relay-map > svg:visible");
const part = (page: Page, id: string) => drawing(page).locator(`[data-node="${id}"]`);
const openPart = (page: Page, name: string) =>
  scale(page).getByRole("button", { name: `Explore ${name}` });

/** The parts and links drawn at full strength, in alphabetical order. */
function standingOut(page: Page): Promise<{ parts: string[]; links: string[] }> {
  return drawing(page).evaluate((svg) => {
    const strong = (element: Element) => getComputedStyle(element).opacity === "1";
    const names = (kind: "node" | "route") =>
      [...svg.querySelectorAll<SVGGElement>(`[data-${kind}]`)]
        .filter(strong)
        .map((element) => element.dataset[kind] ?? "")
        .sort();
    return { parts: names("node"), links: names("route") };
  });
}

/** How many of the drawing's parts and links stand out. */
async function strongCount(page: Page): Promise<number[]> {
  const { parts, links } = await standingOut(page);
  return [parts.length, links.length];
}

/** Everything the print-in moves that hasn't reached its final look. */
function unfinished(svg: Locator): Promise<number> {
  return svg.evaluate((drawn) => {
    const partial = [drawn, ...drawn.querySelectorAll("*")].filter((element) => {
      const { opacity, strokeDasharray } = getComputedStyle(element);
      return (
        opacity !== "1" || (strokeDasharray !== "none" && !element.hasAttribute("stroke-dasharray"))
      );
    });
    return partial.length;
  });
}

/** Every part and link of the shop. */
const WHOLE = [23, 25];
const AROUND_ORDERS = {
  parts: ["db", "events", "gateway", "orders", "payments"],
  links: ["gateway>orders", "orders>db", "orders>events", "orders>payments"],
};

test("prints in when it is seen and ends complete, moving nothing below it", async ({ page }) => {
  await page.goto(URL);
  await expect(openPart(page, "Orders")).toBeAttached();
  await heightSettles(page);
  const below = () =>
    page.getByRole("contentinfo").evaluate((it) => it.getBoundingClientRect().top + scrollY);
  const before = await below();
  expect(await unfinished(drawing(page))).toBeGreaterThan(0);

  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  await expect(part(page, "replica")).toContainText("Orders replica");
  expect(await below()).toBe(before);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("pointing at Orders lights its links and neighbors, and leaving clears them", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto(URL);
    await openPart(page, "Orders").hover();
    await expect.poll(() => standingOut(page)).toEqual(AROUND_ORDERS);
    const link = drawing(page).locator('[data-route="orders>db"] path');
    await expect(link).toHaveCSS("stroke", "rgb(34, 84, 181)");
    await page.getByRole("heading", { name: "It works for large systems too" }).hover();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });

  test("a link's label lights with its link", { tag: "@desktop" }, async ({ page }) => {
    await page.goto(URL);
    await part(page, "notify").hover();
    await expect(drawing(page).getByText("retry", { exact: true })).toHaveCSS("opacity", "1");
    await expect(drawing(page).getByText("replication")).toHaveCSS("opacity", "0.2");
  });

  test("focusing the control on Orders lights the same, and moving on clears it", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto(URL);
    await scale(page).getByRole("region", { name: "System diagram" }).focus();
    await page.keyboard.press("Tab");
    await expect(openPart(page, "Orders")).toBeFocused();
    await expect.poll(() => standingOut(page)).toEqual(AROUND_ORDERS);
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });
});

test.describe("on a small touch screen", { tag: "@desktop" }, () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    contextOptions: { reducedMotion: "reduce" },
  });

  test("a tap lights a part, and a tap elsewhere clears it", async ({ page }) => {
    await page.goto(URL);
    await part(page, "cdn").tap();
    await expect
      .poll(() => standingOut(page))
      .toEqual({
        parts: ["cdn", "gateway", "mobile", "web"],
        links: ["cdn>gateway", "mobile>cdn", "web>cdn"],
      });
    await page.getByRole("heading", { name: "It works for large systems too" }).tap();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });

  test("a drawing wider than the phone scrolls inside its own labeled box", async ({ page }) => {
    await page.goto(URL);
    const box = scale(page).getByRole("region", { name: "System diagram" });
    await box.focus();
    await expect(box).toBeFocused();
    const from = await box.evaluate((it) => it.scrollLeft);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => box.evaluate((it) => it.scrollLeft)).toBeGreaterThan(from);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});

test("Orders opens, then Payment client, and Back returns twice with nothing left lit", async ({
  page,
}) => {
  await page.goto(URL);
  await jumpTo(scale(page));
  await openPart(page, "Orders").click();
  await expect(viewTitle(scale(page))).toHaveText("Orders");
  await expect.poll(() => strongCount(page)).toEqual([10, 10]);
  await openPart(page, "Payment client").click();
  await expect(viewTitle(scale(page))).toHaveText("Payment client");
  await expect.poll(() => strongCount(page)).toEqual([6, 5]);

  // By keyboard, Back lands on the control of the part it left, which must not light by itself.
  await scale(page).getByRole("button", { name: "Back to Orders" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Orders");
  await scale(page).getByRole("button", { name: "Back to Shop platform" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Shop platform");
  // The camera outlasts the highlight's fade, so nothing can still be on its way.
  await expect(scale(page).locator(".relay-camera")).toHaveCount(0);
  await expect.poll(() => strongCount(page)).toEqual(WHOLE);
});
