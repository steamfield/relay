/** The page fits every width we support, and its diagrams stay readable there. */
import { caption, captions, hero, tour } from "./support/diagram";
import { hiddenWidth, pastTheEdge, smallestText } from "./support/measure";
import { expect, test } from "./support/test";

const SIZES = [
  { width: 320, height: 640, wholeHero: false },
  { width: 360, height: 640, wholeHero: false },
  { width: 768, height: 1024, wholeHero: false },
  { width: 1024, height: 768, wholeHero: true },
  { width: 1280, height: 800, wholeHero: true },
  { width: 1440, height: 900, wholeHero: true },
];

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const { wholeHero, ...size } of SIZES) {
  const promise = wholeHero ? "shows the whole first diagram" : "fits";
  test(`${size.width} by ${size.height} ${promise}, at a readable size`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(caption(hero(page), captions.paid)).toBeVisible();
    if (wholeHero)
      await expect(hero(page).locator(".relay-map svg:visible")).toBeInViewport({ ratio: 1 });
    expect(await pastTheEdge(page)).toBe(0);
    expect(await smallestText(hero(page))).toBeGreaterThanOrEqual(12);
    expect(await smallestText(tour(page))).toBeGreaterThanOrEqual(12);
    for (const diagram of ["[data-scale-diagram]", "[data-start-diagram]"])
      expect(await hiddenWidth(page.locator(diagram)), diagram).toBe(0);
  });
}
