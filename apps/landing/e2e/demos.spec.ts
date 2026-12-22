/** The demos play by themselves, give way to the reader, and leave the page alone. */
import type { Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import {
  caption,
  captions,
  DEMO_TIMEOUT,
  expectPaid,
  hero,
  jumpTo,
  tour,
  viewTitle,
} from "./support/diagram";
import { heightSettles, watchPlayButton, watchShift } from "./support/measure";
import { expect, test } from "./support/test";

const watchAgain = (page: Page) =>
  page.locator("[data-tour]").getByRole("button", { name: "Watch again" });

test.describe.configure({ timeout: 90_000 });

test("the tour opens Payments, shows the waiting charge, and returns to finish the order", async ({
  page,
  isMobile,
}) => {
  const shift = await watchShift(page);
  await page.goto("/");
  const link = page.getByRole("link", { name: "See how it works" });
  await link.focus();
  await jumpTo(tour(page));
  const scrolled = await page.evaluate(() => window.scrollY);

  await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible();
  const played = await watchPlayButton(tour(page));

  await expect(caption(tour(page), captions.timeout)).toBeVisible({ timeout: DEMO_TIMEOUT });
  await expect(viewTitle(tour(page))).toHaveText("Payments", { timeout: DEMO_TIMEOUT });
  await expect(caption(tour(page), captions.queued)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Payments opens/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(viewTitle(tour(page))).toHaveText("Checkout", { timeout: DEMO_TIMEOUT });
  await expect(caption(tour(page), captions.timeout)).toBeVisible();
  await expectPaid(tour(page));

  const { labels, tops } = await played();
  expect(labels).not.toContain("Continue");
  // A phone's drawing is taller than its screen, so there each view keeps its own height.
  if (!isMobile) expect(tops).toHaveLength(1);
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
  expect(await shift()).toBeLessThan(0.02);
});

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("the hero holds its place when scrolled away, plays on when it returns, and starts nothing out of sight", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(hero(page).getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(caption(hero(page), captions.order)).toBeVisible();
    await jumpTo(page.getByRole("contentinfo"));
    await expect(hero(page).getByRole("button", { name: "Continue" })).toHaveCount(1);
    await jumpTo(hero(page));
    await expect(viewTitle(hero(page))).toHaveText("Payments", { timeout: DEMO_TIMEOUT });
    await expectPaid(hero(page));
    await expect(tour(page).getByRole("button", { name: "Pause" })).toHaveCount(0);

    await hero(page).getByRole("button", { name: "Replay" }).click();
    await expect(caption(hero(page), captions.order)).toBeVisible();
    await expect(viewTitle(hero(page))).toHaveText("Payments", { timeout: DEMO_TIMEOUT });
  });

  test("opening a part moves nothing below the diagram, also after the window is resized", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(caption(tour(page), captions.paid)).toBeAttached();
    // Between a phone and a desktop the drawing outgrows the space the stylesheet holds for it.
    await page.setViewportSize({ width: 600, height: 900 });
    await heightSettles(page);
    const below = () =>
      page.getByRole("contentinfo").evaluate((it) => it.getBoundingClientRect().top + scrollY);
    await tour(page).getByRole("button", { name: "Paid", exact: true }).click();
    const before = await below();
    await tour(page).getByRole("button", { name: "Explore Payments" }).first().click();
    await expect(viewTitle(tour(page))).toHaveText("Payments");
    await expect(tour(page).locator(".relay-camera")).toHaveCount(0);
    expect(await below()).toBe(before);
  });

  test("a press while the camera moves stops the tour where the reader is", async ({ page }) => {
    await page.goto("/");
    await jumpTo(tour(page));
    await expect(viewTitle(tour(page))).toHaveText("Payments", { timeout: DEMO_TIMEOUT });
    await tour(page).getByRole("button", { name: "Restart" }).press("Enter");
    // The reader's own playback runs to the end of Payments. The script would have left it by then.
    await expect(tour(page).getByText("Complete · Step 2 of 2")).toBeVisible({
      timeout: DEMO_TIMEOUT,
    });
    await expect(viewTitle(tour(page))).toHaveText("Payments");
  });

  test("choosing a moment shows it at once, and the tour can be played again", async ({ page }) => {
    await page.goto("/");
    await jumpTo(tour(page));
    await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible();
    await page.getByRole("button", { name: /^Payments opens/ }).click();
    await expect(viewTitle(tour(page))).toHaveText("Payments");
    await expect(caption(tour(page), captions.queued)).toBeVisible();

    const replay = watchAgain(page);
    await replay.press("Enter");
    await expect(viewTitle(tour(page))).toHaveText("Checkout");
    await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(replay).toBeFocused();
  });

  test("turning on reduced motion partway finishes the tour at once", async ({ page }) => {
    await page.goto("/");
    await jumpTo(tour(page));
    await expect(viewTitle(tour(page))).toHaveText("Payments", { timeout: DEMO_TIMEOUT });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(viewTitle(tour(page))).toHaveText("Checkout");
    await expect(caption(tour(page), captions.paid)).toBeVisible();
  });
});

test("a choice made before the animations load is kept", async ({ page }) => {
  let load = () => {};
  const loading = new Promise<void>((resolve) => {
    load = resolve;
  });
  await page.route(/\/_astro\/(gsap|Flip|index)[^/]*\.js$/i, async (route) => {
    await loading;
    await route.continue();
  });
  await page.goto("/");
  await jumpTo(tour(page));
  await page.getByRole("button", { name: /^Payments opens/ }).click();
  load();
  // The button appears once the animations are in, which is when the tour would have started.
  await expect(watchAgain(page)).toBeVisible();
  await expect(tour(page)).toHaveAttribute("data-demo", "done");
  await expect(viewTitle(tour(page))).toHaveText("Payments");
});

test("dragging along the story by touch stops the script there", async ({ page, isMobile }) => {
  test.skip(!isMobile, "A mouse press already takes over.");
  await page.goto("/");
  await jumpTo(tour(page));
  await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible();
  const stop = await tour(page).getByRole("button", { name: "Retry", exact: true }).boundingBox();
  if (!stop) throw new Error("The Retry step is not on screen.");
  const touch = await page.context().newCDPSession(page);
  const at = (x: number) => [{ x, y: stop.y + stop.height / 2 }];
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: at(stop.x - 14),
  });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(stop.x - 6) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(tour(page)).toHaveAttribute("data-demo", "done");
  await expect(tour(page).getByRole("button", { name: "Continue" })).toBeVisible();
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a moment chosen while the diagram is out of sight brings the diagram back", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const moment = page.getByRole("button", { name: /^The order closes/ });
    await moment.evaluate((button) => button.scrollIntoView({ block: "start" }));
    await expect(tour(page).locator(".relay-map svg:visible")).not.toBeInViewport();
    await moment.click();
    await expect(tour(page).locator(".relay-map svg:visible")).toBeInViewport({ ratio: 0.5 });
  });

  test("nothing starts, and every step and part still works", async ({ page }) => {
    await page.goto("/");
    for (const demo of [hero(page), tour(page)]) {
      await jumpTo(demo);
      await expect(caption(demo, captions.paid)).toBeVisible();
      await demo.getByRole("button", { name: "Explore Payments" }).first().click();
      await expect(viewTitle(demo)).toHaveText("Payments");
      await demo.getByRole("button", { name: "Back to Checkout" }).click();
      await demo.getByRole("button", { name: "Order", exact: true }).click();
      await expect(caption(demo, captions.order)).toBeVisible();
    }
    await expect(watchAgain(page)).toBeHidden();
  });
});

// The browser logs the blocked download as an error, which the shared `test` would refuse.
unguarded(
  "the hero's drawing shows when its script never arrives",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.route(/\/Hero\.astro.*\.js$/, (route) => route.abort());
    await page.goto("/");
    await expect(hero(page).locator(".relay-map svg:visible").first()).toHaveCSS("opacity", "1");
  },
);
