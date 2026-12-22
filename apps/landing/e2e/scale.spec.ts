/** The large system prints in, shows what a part connects to, and opens two levels deep. */
import type { Locator, Page } from "@playwright/test";
import { jumpTo, viewTitle } from "./support/diagram";
import { footerTop, heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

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

/** Every part and link of the overview. */
const WHOLE = [10, 10];
const AROUND_ORDERS = {
  parts: ["edge", "events", "orders", "stripe"],
  links: ["edge>orders", "orders>events", "orders>stripe"],
};

test("prints in when it is seen and ends complete, moving nothing below it", async ({ page }) => {
  await page.goto("/");
  await expect(openPart(page, "Orders")).toBeAttached();
  await heightSettles(page);
  const before = await footerTop(page);
  expect(await unfinished(drawing(page))).toBeGreaterThan(0);

  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  await expect(part(page, "reporting")).toContainText("Reporting");
  expect(await footerTop(page)).toBe(before);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("pointing at Orders lights its links and neighbors, and leaving clears them", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto("/");
    await openPart(page, "Orders").hover();
    await expect.poll(() => standingOut(page)).toEqual(AROUND_ORDERS);
    const link = drawing(page).locator('[data-route="orders>stripe"] path');
    await expect(link).toHaveCSS("stroke", "rgb(34, 84, 181)");
    await page.getByRole("heading", { name: "It works for large systems too" }).hover();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });

  test("focusing a part's control lights it too, and moving on clears it", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto("/");
    await scale(page).getByRole("region", { name: "System diagram" }).focus();
    await page.keyboard.press("Tab");
    await expect(openPart(page, "Website")).toBeFocused();
    await expect
      .poll(() => standingOut(page))
      .toEqual({ parts: ["edge", "web"], links: ["web>edge"] });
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
    await page.goto("/");
    await part(page, "events").tap();
    await expect
      .poll(() => standingOut(page))
      .toEqual({
        parts: ["background", "catalog", "events", "orders", "reporting"],
        links: ["catalog>events", "events>background", "events>reporting", "orders>events"],
      });
    await page.getByRole("heading", { name: "It works for large systems too" }).tap();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });
});

test("Background work opens, then Fulfilment, and Back returns twice with nothing left lit", async ({
  page,
}) => {
  await page.goto("/");
  await jumpTo(scale(page));
  await openPart(page, "Background work").click();
  await expect(viewTitle(scale(page))).toHaveText("Background work");
  await expect(viewTitle(scale(page))).toBeInViewport();
  await expect.poll(() => strongCount(page)).toEqual([9, 10]);
  await openPart(page, "Fulfilment").click();
  await expect(viewTitle(scale(page))).toHaveText("Fulfilment");
  await expect.poll(() => strongCount(page)).toEqual([8, 7]);

  // By keyboard, Back lands on the control of the part it left, which must not light by itself.
  await scale(page).getByRole("button", { name: "Back to Background work" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Background work");
  await scale(page).getByRole("button", { name: "Back to Online shop" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Online shop");
  // The camera outlasts the highlight's fade, so nothing can still be on its way.
  await expect(scale(page).locator(".relay-camera")).toHaveCount(0);
  await expect.poll(() => strongCount(page)).toEqual(WHOLE);
});
