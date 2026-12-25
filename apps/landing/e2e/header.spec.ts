/** The header stays on screen on every page, holds its controls at every width, and covers nothing. */
import type { Locator, Page } from "@playwright/test";
import { tour } from "./support/diagram";
import { pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const STAR = "Star Relay on GitHub";

const header = (page: Page) => page.getByRole("banner");
const top = (element: Locator) => element.evaluate((el) => el.getBoundingClientRect().top);
const bottom = (element: Locator) => element.evaluate((el) => el.getBoundingClientRect().bottom);

/**
 * How many whole pixels an element's top is below the header. Negative when the header covers some of it.
 * Browsers scroll by fractions of a pixel, which nobody sees.
 */
const clearance = async (element: Locator) =>
  Math.round((await top(element)) - (await bottom(header(element.page()))));

async function scrollToTheEnd(page: Page) {
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
}

/** Whether pressing anywhere along the header's middle reaches the header and nothing over it. */
const isOnTop = (page: Page) =>
  header(page).evaluate((bar) => {
    const { top, height, width } = bar.getBoundingClientRect();
    return [0.02, 0.25, 0.5, 0.75, 0.98].every((share) =>
      bar.contains(document.elementFromPoint(width * share, top + height / 2)),
    );
  });

async function expectAtTheTop(page: Page) {
  await expect.poll(() => top(header(page))).toBe(0);
  expect(await isOnTop(page)).toBe(true);
}

for (const path of ["/", "/docs/", "/docs/author-guide/", "/404.html"])
  test(`stays at the top of ${path}, over everything that scrolls`, async ({ page }) => {
    // The 404 page is shorter than a tall window.
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 400 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto(path);
    await scrollToTheEnd(page);
    await expectAtTheTop(page);
    // On the page's own paper, so nothing shows through.
    await expect(header(page)).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });

// 720 px is a 1440 px window at 200% zoom.
for (const { width, links } of [
  { width: 320, links: ["Relay", "Docs", "Playground", STAR] },
  { width: 390, links: ["Relay", "Docs", "Playground", STAR] },
  { width: 639, links: ["Relay", "Docs", "Playground", STAR] },
  { width: 640, links: ["Relay", "Docs", "Playground", STAR, "Get started"] },
  { width: 720, links: ["Relay", "Docs", "Playground", STAR, "Get started"] },
  { width: 1440, links: ["Relay", "Docs", "Playground", STAR, "Get started"] },
])
  test(`holds its controls in one row at ${width} px, each easy to hit`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/docs/");
    const theme = header(page).getByRole("button", { name: "Dark theme" });
    await expect(theme).toBeVisible();
    const shown = header(page).getByRole("link");
    await expect(shown).toHaveCount(links.length);
    for (const [index, name] of links.entries())
      await expect(shown.nth(index)).toHaveAccessibleName(name);

    const middles = new Set<number>();
    for (const control of [...(await shown.all()), theme]) {
      const box = await control.boundingBox();
      if (!box) throw new Error("A control in the header isn't showing.");
      expect(box.height).toBeGreaterThanOrEqual(44);
      middles.add(Math.round(box.y + box.height / 2));
    }
    expect(middles.size).toBe(1);
    expect(await pastTheEdge(page)).toBe(0);
  });

test("its links lead to the repository and the first page of the docs", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/");
  await expect(header(page).getByRole("link", { name: STAR })).toHaveAttribute(
    "href",
    "https://github.com/steamfield/relay",
  );
  await header(page).getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/docs\/getting-started\/$/);
});

test("the star asks GitHub for nothing", { tag: "@desktop" }, async ({ page }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  await page.goto("/");
  await expect(header(page).getByRole("button", { name: "Dark theme" })).toBeVisible();
  // A count would be asked for once the browser is idle.
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  expect([...hosts]).toEqual([new URL(page.url()).host]);
});

for (const { path, current } of [
  { path: "/docs/", current: "page" },
  { path: "/docs/author-guide/", current: "true" },
])
  test(`marks Docs as where you are on ${path}`, async ({ page }) => {
    await page.goto(path);
    const docs = header(page).getByRole("link", { name: "Docs" });
    await expect(docs).toHaveAttribute("aria-current", current);
    await expect(header(page).locator("[aria-current]")).toHaveCount(1);
    const colorOf = (link: Locator) => link.evaluate((el) => getComputedStyle(el).color);
    expect(await colorOf(docs)).not.toBe(
      await colorOf(header(page).getByRole("link", { name: "Playground" })),
    );
  });

for (const path of ["/", "/404.html"])
  test(`marks nothing on ${path}`, { tag: "@desktop" }, async ({ page }) => {
    await page.goto(path);
    await expect(header(page).getByRole("link", { name: "Docs" })).toBeVisible();
    await expect(header(page).locator("[aria-current]")).toHaveCount(0);
  });

test("a link to a heading shows the heading below the header", async ({ page }) => {
  await page.goto("/docs/large-systems/");
  const heading = page.getByRole("article").getByRole("heading", { level: 2 }).nth(2);
  const id = await heading.getAttribute("id");
  await page.goto("about:blank");
  await page.goto(`/docs/large-systems/#${id}`);
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect.poll(() => clearance(heading)).toBeGreaterThanOrEqual(0);
});

test("the skip link shows over the header and leads to content below it", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/docs/author-guide/");
  await scrollToTheEnd(page);
  const skip = page.getByRole("link", { name: "Skip to content" });
  await skip.focus();
  await expect(skip).toBeInViewport({ ratio: 1 });
  const isUncovered = await skip.evaluate((link) => {
    const { left, top, width, height } = link.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2) === link;
  });
  expect(isUncovered).toBe(true);
  await page.keyboard.press("Enter");
  await expect.poll(() => clearance(page.getByRole("main"))).toBe(0);
});

test("a press brings a drawing out from behind the header when only the header hides too much of it", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(tour(page).getByRole("group", { name: "Playback" })).toBeAttached();
  // Half of the drawing and 20 px more are in the window, and the header covers 64 px of that.
  await tour(page).evaluate((drawing) => {
    const box = drawing.getBoundingClientRect();
    const inWindow = Math.min(box.height, innerHeight) / 2 + 20;
    scrollTo({ top: scrollY + box.bottom - inWindow, behavior: "instant" });
  });
  expect(await clearance(tour(page))).toBeLessThan(0);
  const moment = page.getByRole("button", { name: /^The order closes/ });
  // A pointer or `focus()` would scroll to the button first.
  await moment.evaluate((button: HTMLElement) => button.click());
  await expect.poll(() => clearance(tour(page))).toBeGreaterThanOrEqual(0);
});

test("the lists beside a docs page start below the header and end with the window", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto("/docs/author-guide/");
  await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
  const pages = page.getByRole("navigation", { name: "Docs", exact: true });
  await expect.poll(() => clearance(pages)).toBe(0);
  expect(await bottom(pages)).toBe(500);
  const last = pages.getByRole("link", { name: "Support and limits" });
  await last.focus();
  await expect(last).toBeInViewport({ ratio: 1 });

  const outline = page.getByRole("navigation", { name: "On this page" });
  await expect(outline.getByRole("heading")).toBeInViewport({ ratio: 1 });
  expect(await clearance(outline)).toBeGreaterThanOrEqual(0);
  const lastHeading = outline.getByRole("link").last();
  await lastHeading.focus();
  await expect(lastHeading).toBeInViewport({ ratio: 1 });
});

test("the controls Relay pins while a long sequence scrolls stay below the header", async ({
  page,
}) => {
  await page.goto("/docs/author-guide/");
  const figure = page
    .getByRole("article")
    .locator('.relay-figure[data-type="sequence"]')
    .filter({ has: page.getByRole("group", { name: "Playback" }) })
    .first();
  const playback = figure.getByRole("group", { name: "Playback" });
  const play = playback.getByRole("button", { name: "Play from start" });
  await expect(play).toBeVisible();
  // Scrolled until the controls' own place in the drawing is above the window.
  await play.evaluate((button) =>
    scrollTo({ top: scrollY + button.getBoundingClientRect().bottom + 40, behavior: "instant" }),
  );
  for (const pinned of [playback.getByRole("heading").first(), play]) {
    await expect(pinned).toBeInViewport({ ratio: 1 });
    expect(await clearance(pinned)).toBeGreaterThanOrEqual(0);
  }
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("it stays at the top, and the theme button that couldn't work is hidden", async ({
    page,
  }) => {
    await page.goto("/docs/author-guide/#colors");
    const heading = page.getByRole("heading", { name: "Colors", exact: true });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect(await clearance(heading)).toBeGreaterThanOrEqual(0);
    await expect(header(page).getByRole("link", { name: STAR })).toBeInViewport({ ratio: 1 });
    await expect(header(page).getByRole("button", { name: "Dark theme" })).toBeHidden();
  });
});
