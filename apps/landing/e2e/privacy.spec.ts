/** The privacy page lists what the site really sends, and every page's footer leads to it. */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { events } from "../src/analytics/events";
import { pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const ADDRESS = "https://relay.steamfield.io/privacy/";
const REPOSITORY = "https://github.com/steamfield/relay";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
/** The smallest side of a link a finger can hit without catching the next one. */
const TOUCH_TARGET = 44;

const footer = (page: Page) => page.getByRole("contentinfo");

test("the page names every event the site sends", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/privacy/");
  const counted = page.getByRole("list", { name: "What the site counts" });
  await expect(counted.getByRole("code")).toHaveText(["$pageview", ...Object.values(events)]);
  // Each has a sentence before its name.
  await expect(counted.getByRole("listitem")).toHaveText(
    ["$pageview", ...Object.values(events)].map(() => /^You \w.*\. \S+$/),
  );
});

test("the page has an address of its own and is in the sitemap", { tag: "@desktop" }, async ({
  page,
  request,
}) => {
  await page.goto("/privacy/");
  await expect(page).toHaveTitle("Privacy · Relay");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", ADDRESS);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  expect(await (await request.get("/sitemap-0.xml")).text()).toContain(`<loc>${ADDRESS}</loc>`);
});

test("a question goes to the project's issues", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/privacy/");
  await expect(
    page.getByRole("main").getByRole("link", { name: "Open an issue on GitHub" }),
  ).toHaveAttribute("href", `${REPOSITORY}/issues`);
});

for (const path of ["/", "/docs/", "/docs/render/", "/privacy/", "/404.html"])
  test(`the footer of ${path} has its links in named groups`, { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.goto(path);
    const linksOf = (name: string) =>
      footer(page)
        .getByRole("list", { name, exact: true })
        .getByRole("link")
        .evaluateAll((links) =>
          links.map((link) => [link.textContent?.trim(), link.getAttribute("href")]),
        );
    expect(await linksOf("Product")).toEqual([
      ["Docs", "/docs/"],
      ["Playground", "/playground/#playground"],
      ["npm", "https://www.npmjs.com/package/@steamfield/relay"],
    ]);
    expect(await linksOf("Project")).toEqual([
      ["GitHub", REPOSITORY],
      ["Changelog", `${REPOSITORY}/blob/main/CHANGELOG.md`],
      ["MIT license", `${REPOSITORY}/blob/main/LICENSE`],
      ["Report a problem", `${REPOSITORY}/issues`],
    ]);
    expect(await linksOf("Site")).toEqual([["Privacy", "/privacy/"]]);
  });

test("the footer's links are easy to touch at 320 px", { tag: "@desktop" }, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/privacy/");
  const heights = await footer(page)
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));
  expect(heights).toHaveLength(8);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(TOUCH_TARGET);
});

for (const width of [320, 390, 1440])
  test(`nothing on the page is wider than ${width} px`, { tag: "@desktop" }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/privacy/");
    expect(await pastTheEdge(page)).toBe(0);
  });

for (const colorScheme of ["light", "dark"] as const)
  test(`the page has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/privacy/");
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the footer leads to the page, and all of it can be read", async ({ page }) => {
    await page.goto("/");
    await footer(page).getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy\/$/);
    const paragraphs = await page.getByRole("main").getByRole("paragraph").all();
    expect(paragraphs.length).toBeGreaterThan(5);
    for (const paragraph of paragraphs) await expect(paragraph).toBeVisible();
  });
});
