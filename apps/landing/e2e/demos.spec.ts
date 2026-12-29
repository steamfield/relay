/** The demos play by themselves, give way to the reader, and leave the page alone. */
import type { Page } from "@playwright/test";
import {
  caption,
  captions,
  DEMO_TIMEOUT,
  expectPaid,
  hero,
  hideTabOnceShown,
  jumpTo,
  setTabHidden,
  tour,
  viewTitle,
} from "./support/diagram";
import {
  answer,
  charge,
  choice,
  compare,
  expectComparison,
  expectLegend,
  expectPlainFlowchart,
  expectPlainSequence,
  openStripe,
  sequenceSource,
  shop,
  start,
} from "./support/examples";
import {
  footerTop,
  heightSettles,
  roomBelow,
  watchPlayButton,
  watchShift,
} from "./support/measure";
import { holdFiles } from "./support/network";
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
  const link = page.getByRole("link", { name: "Open the playground" }).first();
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

test("the hero's drawing shows before any script arrives", async ({ page }) => {
  // Requests that never finish, as on a slow connection.
  await page.route("**/_astro/*.js", () => {});
  await page.goto("/", { waitUntil: "commit" });
  const drawing = hero(page).locator(".relay-map svg:visible");
  // The page arrives in pieces, and until all of it and its stylesheet are there the count can be 1 by chance.
  await page.waitForFunction(() => document.readyState !== "loading");
  await expect(drawing).toHaveCount(1);
  await expect(drawing.locator('[data-node="orders"]')).toBeInViewport();
  await expect(drawing).toHaveCSS("opacity", "1", { timeout: 1000 });
});

test("on a phone the hero leaves no empty space below Payments", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Wide views share a height.");
  const animations = await holdFiles(page, /\/_astro\/gsap[^/]*\.js$/);
  await page.goto("/");
  const diagram = hero(page);
  await diagram.getByRole("button", { name: "Explore Payments" }).first().click();
  await expect(viewTitle(diagram)).toHaveText("Payments");
  animations.release();
  await expect(diagram.locator(".relay-camera")).toHaveCount(0);
  const walkthrough = diagram.locator("details:visible");
  await expect(walkthrough).toBeVisible();
  expect(await roomBelow(walkthrough, diagram)).toBeLessThan(64);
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

    await hero(page).getByRole("button", { name: "Replay" }).press("Enter");
    await expect(caption(hero(page), captions.order)).toBeVisible();
    await hero(page).locator(".relay-camera").waitFor({ timeout: DEMO_TIMEOUT });
    // The button that was pressed went away with the checkout's view.
    await expect(viewTitle(hero(page))).toHaveText("Payments");
    await expect(viewTitle(hero(page))).toBeFocused();
  });

  test("a background tab holds the demo, also while its pointer is on the way", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/");
    await hideTabOnceShown(hero(page).locator("[data-pointer]"));
    await page.clock.runFor(10_000);
    await expect(viewTitle(hero(page))).toHaveText("Checkout");
    await expect(caption(hero(page), captions.timeout)).toBeVisible();
    await expect(hero(page).getByRole("button", { name: "Continue" })).toBeVisible();
    await setTabHidden(page, false);
    await expect(viewTitle(hero(page))).toHaveText("Payments");
  });

  test("moving into the diagram with Tab hands it to the reader", async ({ page }) => {
    await page.goto("/");
    await expect(caption(hero(page), captions.order)).toBeVisible();
    await page.getByRole("button", { name: "Copy", exact: true }).first().focus();
    await page.keyboard.press("Tab");
    await expect(hero(page).locator(":focus")).toHaveCount(1);
    // The story plays on. The script would have opened Payments before the retry.
    const next = hero(page).getByRole("heading", {
      name: new RegExp(`^(Payments|${captions.retry})$`),
    });
    await next.first().waitFor({ timeout: DEMO_TIMEOUT });
    expect(await next.first().textContent()).toBe(captions.retry);
  });

  test("opening a part moves nothing below the diagram, also after the window is resized", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(caption(tour(page), captions.paid)).toBeAttached();
    // Between a phone and a desktop the drawing outgrows the space the stylesheet holds for it.
    await page.setViewportSize({ width: 600, height: 900 });
    await heightSettles(page);
    await tour(page).getByRole("button", { name: "Paid", exact: true }).click();
    const before = await footerTop(page);
    await tour(page).getByRole("button", { name: "Explore Payments" }).first().click();
    await expect(viewTitle(tour(page))).toHaveText("Payments");
    await expect(tour(page).locator(".relay-camera")).toHaveCount(0);
    expect(await footerTop(page)).toBe(before);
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
  await page.clock.install();
  const animations = await holdFiles(page, /\/_astro\/(gsap|Flip)[^/]*\.js$/);
  await page.goto("/");
  await animations.requested;
  await jumpTo(tour(page));
  await page.getByRole("button", { name: /^Payments opens/ }).click();
  await expect(watchAgain(page)).toBeHidden();
  animations.release();
  // The button appears once the animations are in, which is when the tour would have started.
  await expect(watchAgain(page)).toBeVisible();
  // Longer than the whole tour, which would leave the checkout on screen.
  await page.clock.runFor(60_000);
  await expect(viewTitle(tour(page))).toHaveText("Payments");
  await expect(caption(tour(page), captions.queued)).toBeVisible();
});

test("dragging along the story by touch stops the script there", async ({ page, isMobile }) => {
  test.skip(!isMobile, "A mouse press already takes over.");
  await page.clock.install();
  await page.goto("/");
  await jumpTo(tour(page));
  await expect(tour(page).getByRole("button", { name: "Pause" })).toBeVisible();
  const retry = tour(page).getByRole("button", { name: "Retry", exact: true });
  await retry.scrollIntoViewIfNeeded();
  const stop = await retry.boundingBox();
  if (!stop) throw new Error("The Retry step is not on screen.");
  const touch = await page.context().newCDPSession(page);
  const at = (x: number) => [{ x, y: stop.y + stop.height / 2 }];
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: at(stop.x - 14),
  });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(stop.x - 6) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(tour(page).getByRole("button", { name: "Continue" })).toBeVisible();
  await page.clock.runFor(10_000);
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

test("switching the pasted example changes both the plain Mermaid and the drawing", async ({
  page,
}) => {
  await page.goto("/");
  const example = start(page);
  await expectPlainFlowchart(example);
  await expect(choice(example, "Flowchart")).toBeChecked();
  await choice(example, "Sequence").check();
  await expectPlainSequence(example);
  await expect(example.getByRole("code").filter({ hasText: "```mermaid" })).toHaveCount(1);
  await expect(example.getByRole("region", { name: "System diagram" })).toBeHidden();

  await choice(example, "Flowchart").check();
  await expectPlainFlowchart(example);
  await expect(example.getByRole("code").filter({ hasText: "```mermaid" })).toHaveCount(1);
  await expect(example.getByRole("region").filter({ hasText: "Charge $42" })).toBeHidden();
});

test("Mermaid and Relay draw the same sequence from the listing beside them", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.goto("/");
  const comparison = compare(page);
  await expect(choice(comparison, "Flowchart")).toBeChecked();
  await choice(comparison, "Sequence").check();
  await choice(comparison, "Mermaid").check();
  await expectComparison(comparison, "Mermaid");
  await expect(comparison.getByRole("img")).toHaveCount(1);
  const source = await sequenceSource(comparison).innerText();

  // The sequence swaps at once, even if the flowchart's animation clock can't advance.
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await choice(comparison, "Relay").check();
  await expect(
    comparison.getByRole("img", { name: /^Mermaid\b/, includeHidden: true }),
  ).toBeHidden();
  await expectComparison(comparison, "Relay");
  await expect(comparison.getByRole("img")).toHaveCount(1);
  expect(await sequenceSource(comparison).innerText()).toBe(source);

  await page.clock.resume();
  await choice(comparison, "Flowchart").check();
  await expect(sequenceSource(comparison)).toBeHidden();
  await expect(comparison.getByRole("code").filter({ hasText: "flowchart" })).toBeVisible();
});

test("the docs diagram explains the author’s color", { tag: "@desktop" }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expectLegend(page);
});

test("a sequence chosen while the player downloads stays chosen when Stripe opens", {
  tag: "@desktop",
}, async ({ page }) => {
  const player = await holdFiles(page, /\/_astro\/sequence[^/]*\.js$/);
  const example = start(page);
  try {
    await page.goto("/", { waitUntil: "commit" });
    await jumpTo(shop(page));
    await player.requested;
    await expect(choice(example, "Sequence")).toBeVisible();
    await choice(example, "Sequence").check();
  } finally {
    player.release();
  }
  await openStripe(page);
  await expect(shop(page).getByRole("button", { name: "Play from start" })).toBeVisible();
  await expect(choice(example, "Sequence")).toBeChecked();
  await expectPlainSequence(example);
});

test("with reduced motion the sequence waits for the reader and both switches work", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await jumpTo(shop(page));
  await openStripe(page);
  const playback = shop(page).getByRole("group", { name: "Playback" });
  await expect(caption(playback, charge)).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(caption(playback, charge)).toBeVisible();
  await playback.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(caption(playback, answer)).toBeVisible();

  await choice(start(page), "Sequence").check();
  await expectPlainSequence(start(page));
  await choice(compare(page), "Sequence").check();
  await choice(compare(page), "Mermaid").check();
  await page.clock.runFor(10_000);
  await expect(choice(compare(page), "Mermaid")).toBeChecked();
  await expectComparison(compare(page), "Mermaid");
});
