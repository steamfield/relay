/** The page fits every width we support, and its diagrams stay readable there. */
import { gzipSync } from "node:zlib";
import type { Locator, Request } from "@playwright/test";
import { caption, captions, DEMO_TIMEOUT, hero, jumpTo, tour, viewTitle } from "./support/diagram";
import { answer, expectStripe, openStripe, shop, stripe } from "./support/examples";
import { hiddenWidth, pastTheEdge, smallestText } from "./support/measure";
import { expect, test } from "./support/test";

const SIZES = [
  { width: 320, height: 640, wholeHero: false },
  { width: 360, height: 640, wholeHero: false },
  { width: 768, height: 1024, wholeHero: false },
  { width: 1020, height: 768, wholeHero: false },
  { width: 1024, height: 768, wholeHero: true },
  { width: 1280, height: 800, wholeHero: true },
  { width: 1440, height: 900, wholeHero: true },
];

test.use({ contextOptions: { reducedMotion: "reduce" } });

async function openPart(demo: Locator, name: string) {
  const open = demo.getByRole("button", { name: `Explore ${name}`, exact: true });
  await expect(open).toBeVisible();
  await open.click();
  await expect(viewTitle(demo)).toHaveText(name);
}

for (const { wholeHero, ...size } of SIZES) {
  test.describe(() => {
    // A phone's scrollbar lies over the page. A desktop's can take 15 px from it, and no phone is that narrow.
    if (size.width < 500) test.use({ isMobile: true, hasTouch: true });
    const promise = wholeHero ? "shows the whole first diagram" : "fits";
    test(`${size.width} by ${size.height} ${promise}, at a readable size`, {
      tag: "@desktop",
    }, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/");
      await expect(caption(hero(page), captions.paid)).toBeVisible();
      if (wholeHero)
        await expect(hero(page).locator(".relay-map svg:visible")).toBeInViewport({ ratio: 1 });
      // A narrow drawing shows the last step's parts, which start at Orders.
      const orders = hero(page).locator('.relay-map svg:visible [data-node="orders"]');
      await expect(orders).toBeInViewport({ ratio: 1 });
      const command = page.getByText("npm install @steamfield/relay", { exact: true }).first();
      // A phone's first screen leaves the command out, so the drawing starts on it.
      if (size.width < 640) await expect(command).toBeHidden();
      else await expect(command).toBeInViewport({ ratio: 1 });
      expect(await pastTheEdge(page)).toBe(0);
      expect(await smallestText(hero(page))).toBeGreaterThanOrEqual(12);
      expect(await smallestText(tour(page))).toBeGreaterThanOrEqual(12);
      for (const diagram of ["[data-scale-diagram]", "[data-start-diagram]"])
        expect(await hiddenWidth(page.locator(diagram)), diagram).toBe(0);

      for (const plan of await page.locator("[data-scale-plan]").all())
        expect(await hiddenWidth(plan), "Winter plan").toBe(0);

      if (size.width !== 320 && size.width !== 1020) return;
      const demo = shop(page);
      await jumpTo(demo);
      for (const name of ["Orders", "Order writer", "Order store", "Order API"]) {
        await openPart(demo, name);
        expect(await hiddenWidth(demo), name).toBe(0);
        expect(await pastTheEdge(page), name).toBe(0);
        if (name !== "Orders") await demo.getByRole("button", { name: "Back to Orders" }).click();
      }
    });
  });
}

test("the state player loads only near the shop and stays under 9 KiB gzip", {
  tag: "@desktop",
}, async ({ page }) => {
  const requests: Request[] = [];
  page.on("request", (request) => {
    if (/\/_astro\/state[^/]*\.js$/.test(request.url())) requests.push(request);
  });
  await page.goto("/");
  await expect(caption(hero(page), captions.paid)).toBeVisible();
  await expect(shop(page)).not.toBeInViewport();
  await page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
  expect(requests.map((request) => request.url())).toEqual([]);

  const demo = shop(page);
  await jumpTo(demo);
  await openPart(demo, "Orders");
  await openPart(demo, "Order writer");
  await expect(demo.getByRole("group", { name: "Playback" })).toBeVisible();
  // Astro can split the player into more than one file.
  let bytes = 0;
  for (const request of requests) {
    const response = await request.response();
    if (!response) throw new Error(`No response for ${request.url()}`);
    bytes += gzipSync(await response.body()).length;
  }
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(9 * 1024);
});

test.describe("playing Stripe in the shop", { tag: "@desktop" }, () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  for (const size of SIZES.filter(({ width }) => [1280, 768, 360].includes(width))) {
    test(`at ${size.width} px the payment plays without sideways scroll and Back focuses Stripe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/");
      await jumpTo(shop(page));
      await openStripe(page);
      await expectStripe(page);
      expect(await pastTheEdge(page)).toBe(0);

      const demo = shop(page);
      await demo.getByRole("button", { name: "Play from start" }).click();
      await expect(demo.getByText("Playing · Step 1 of 2")).toBeVisible();
      await expect(demo.getByText("Complete · Step 2 of 2")).toBeVisible({ timeout: DEMO_TIMEOUT });
      await expect(caption(demo, answer)).toBeVisible();
      expect(await pastTheEdge(page)).toBe(0);

      await demo.getByRole("button", { name: "Back to Online shop" }).press("Enter");
      await expect(viewTitle(demo)).toHaveText("Online shop");
      await expect(stripe(page)).toBeFocused();
      expect(await pastTheEdge(page)).toBe(0);
    });
  }
});

test("the plan loads only near the shop and stays under 8 KiB gzip", {
  tag: "@desktop",
}, async ({ page }) => {
  const requests: Request[] = [];
  page.on("request", (request) => {
    if (/\/_astro\/(gantt|plan-data)[^/]*\.js$/.test(request.url())) requests.push(request);
  });
  await page.goto("/");
  await expect(caption(hero(page), captions.paid)).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
  expect(requests.map((request) => request.url())).toEqual([]);

  await shop(page).evaluate((host) =>
    scrollTo({
      top: host.getBoundingClientRect().top + scrollY - innerHeight * 1.5,
      behavior: "instant",
    }),
  );
  await expect(page.locator("[data-scale-plan] .relay-row").first()).toBeVisible();
  let bytes = 0;
  for (const request of requests) {
    const response = await request.response();
    if (!response) throw new Error(`No response for ${request.url()}`);
    bytes += gzipSync(await response.body()).length;
  }
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(8 * 1024);
});
