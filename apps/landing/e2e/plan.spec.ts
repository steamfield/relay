/** A visitor can follow the winter plan to the shop and find the same task again. */
import type { Locator, Page } from "@playwright/test";
import { jumpTo } from "./support/diagram";
import { openStripe, shop } from "./support/examples";
import { footerTop, heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

const plan = (page: Page) => page.locator("[data-scale-plan]");
const provider = "Move to a new card provider";
const row = (page: Page) => plan(page).getByRole("link", { name: new RegExp(`^${provider},`) });
const line = (page: Page) => shop(page).getByRole("status").filter({ hasText: provider });
const back = (page: Page) => shop(page).getByRole("button", { name: "Return to Winter plan" });
/** What a link leads to stops under the header, which is this tall. */
const HEADER = 64;
const top = (element: Locator) => element.evaluate((el) => el.getBoundingClientRect().top);

async function expectReturn(page: Page, before: number) {
  await expect(row(page)).toBeFocused();
  await expect.poll(async () => Math.abs((await top(row(page))) - before)).toBeLessThanOrEqual(1);
  await expect(line(page)).toBeHidden();
}

// A tag has to touch its part or sit just clear of it.
async function taggedParts(page: Page) {
  return shop(page)
    .locator(".relay-map:visible")
    .evaluate((map) => {
      const tags = [...map.querySelectorAll(".relay-tag")].map((tag) =>
        tag.getBoundingClientRect(),
      );
      return [...map.querySelectorAll<SVGGElement>("[data-node]")]
        .filter((node) => {
          const part = node.getBoundingClientRect();
          return (
            part.width &&
            tags.some(
              (tag) =>
                tag.left < part.right &&
                tag.right > part.left &&
                tag.bottom >= part.top - 3 &&
                tag.top <= part.bottom + 3,
            )
          );
        })
        .map((node) => node.dataset.node)
        .sort();
    });
}

test("pressing a task before the shop prints shows the whole shop and returns to the same row", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(plan(page)).toBeAttached();
  await jumpTo(plan(page));
  await expect(row(page)).toBeInViewport({ ratio: 1 });
  const task = plan(page).locator('svg:visible a[data-task="provider"]');
  await task.scrollIntoViewIfNeeded();
  const drawing = shop(page).locator(".relay-map > svg:visible");
  // Waiting for the drawing after the scroll would let the print finish on its own.
  const print = await drawing.evaluateHandle((svg) => {
    const complete = () =>
      [svg, ...svg.querySelectorAll("*")].every((part) => {
        const { opacity, strokeDasharray } = getComputedStyle(part);
        return (
          opacity === "1" && (strokeDasharray === "none" || part.hasAttribute("stroke-dasharray"))
        );
      });
    const state = { before: complete(), onArrival: false };
    document.addEventListener("focusin", (event) => {
      if (event.target instanceof Element && event.target.matches(".relay-visit"))
        state.onArrival = complete();
    });
    return state;
  });
  const before = await top(row(page));
  if (isMobile) await task.tap();
  else await task.click();
  await expect(line(page)).toBeFocused();
  expect(await print.jsonValue()).toEqual({ before: false, onArrival: true });
  await expect(line(page)).toContainText(`${provider} changes Orders and Stripe`);
  await expect.poll(async () => Math.abs((await top(line(page))) - HEADER)).toBeLessThanOrEqual(1);
  await expect(shop(page).locator(".relay-tag:visible")).toHaveText(["Changes", "Changes"]);
  expect(await taggedParts(page)).toEqual(["orders", "stripe"]);
  if (isMobile) await back(page).tap();
  else await back(page).click();
  await expectReturn(page, before);
});

test("the work under way below Stripe leads to its task in the plan", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#scale-title");
  await expect(row(page)).toBeVisible();
  await expect(shop(page).locator(".relay-planned:visible")).toHaveCount(0);
  await openStripe(page);
  const planned = shop(page).locator(".relay-planned:visible");
  await expect(planned).toContainText(`Under way: ${provider}`);
  const link = planned.getByRole("link", { name: provider });
  await link.click();
  await expect(row(page)).toBeFocused();
  await expect(row(page)).toBeInViewport({ ratio: 1 });
  await page.goBack();
  await expect(link).toBeFocused();
});

test("Enter follows a task and returns, then Tab reveals the plan in words", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/");
  await expect(plan(page)).toBeAttached();
  await jumpTo(plan(page));
  const words = plan(page).locator("figcaption");
  await expect(row(page)).toBeVisible();
  await plan(page).getByRole("region").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(row(page)).toBeFocused();
  await row(page).scrollIntoViewIfNeeded();
  const before = await top(row(page));
  await page.keyboard.press("Enter");
  await expect(line(page)).toBeFocused();
  await expect.poll(async () => Math.abs((await top(line(page))) - HEADER)).toBeLessThanOrEqual(1);
  for (const name of ["Orders", "Stripe", "Return to Winter plan"]) {
    await page.keyboard.press("Tab");
    await expect(line(page).getByRole("button", { name })).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expectReturn(page, before);
  for (const name of [/^Pay without an account/, /^Follow a parcel/]) {
    await page.keyboard.press("Tab");
    await expect(plan(page).getByRole("link", { name })).toBeFocused();
  }
  expect(await words.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(1);
  await page.keyboard.press("Tab");
  const first = words.getByRole("link").first();
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport();
  expect(await words.evaluate((el) => el.clientHeight)).toBeGreaterThan(1);
});

test("mounting the shop and then the plan leaves the page the same length", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(plan(page)).toBeAttached();
  await heightSettles(page);
  const before = await footerTop(page);
  const order = await page.evaluateHandle(() => {
    const mounted: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const { target } of records)
        if (target instanceof Element)
          mounted.push(target.closest("[data-scale-plan]") ? "plan" : "shop");
    });
    for (const root of document.querySelectorAll(
      "[data-scale-diagram] [data-relay-root], [data-scale-plan] [data-relay-root]",
    ))
      observer.observe(root, { attributeFilter: ["data-relay-active"] });
    return mounted;
  });
  await jumpTo(shop(page));
  await expect(row(page)).toBeVisible();
  await heightSettles(page);
  expect(await order.jsonValue()).toEqual(["shop", "plan"]);
  expect(await footerTop(page)).toBe(before);
});

for (const [width, height] of [
  [320, 568],
  [375, 667],
] as const)
  test(`a plan reached by itself on a ${width} px phone leads to the shop and back`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "only on a phone is the shop far above the plan");
    // With motion, the page glides back to where the reader was after a reload.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const task = plan(page).locator('svg:visible a[data-task="parcels"]');
    await jumpTo(task);
    // The diagrams near it turn on now. A reload in the middle of that comes back to a place in between.
    await expect(plan(page).locator("[data-relay-active]")).toBeAttached();
    await heightSettles(page);
    await page.reload();
    const linked = plan(page).getByRole("link", { name: /^Follow a parcel,/ });
    await expect(linked).toBeVisible();
    await expect.poll(async () => Math.abs((await top(task)) - HEADER)).toBeLessThanOrEqual(1);
    const before = await top(linked);
    await task.tap();
    await expect(shop(page).locator(".relay-tag:visible")).toHaveCount(2);
    await back(page).tap();
    await expect(linked).toBeFocused();
    await expect.poll(async () => Math.abs((await top(linked)) - before)).toBeLessThanOrEqual(1);
  });
