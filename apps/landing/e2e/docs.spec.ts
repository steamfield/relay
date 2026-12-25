/** The docs: every page is there, its diagrams play, and it reads well without scripts and on a phone. */
import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, test as unguarded } from "@playwright/test";
import { docsPages } from "../src/docs/pages";
import { DEMO_TIMEOUT } from "./support/diagram";
import { heightSettles, pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
/** The pages with the most in them: every type of diagram, connected diagrams, and long tables. */
const longPages = ["/docs/author-guide/", "/docs/large-systems/", "/docs/language/"];

const article = (page: Page) => page.getByRole("article");
const flowcharts = (page: Page) => article(page).locator(".relay-figure:not([data-type])");
const sequences = (page: Page) => article(page).locator('.relay-figure[data-type="sequence"]');

/** The first of `figures` that plays, once its controls are there. */
const playable = (figures: Locator) =>
  figures.filter({ has: figures.page().getByRole("group", { name: "Playback" }) }).first();

/** The first diagram that scripts have reached, with something to play or to open. */
const mounted = (page: Page) =>
  article(page)
    .getByRole("group", { name: "Playback" })
    .or(article(page).locator("[data-relay-active]"))
    .first();

/** The drawing the docs open with. */
const homeDrawing = (page: Page) => page.locator("[data-docs-home]");
const homeSteps = [
  "You add a photo, and your phone waits",
  "The photo is safe, so your phone can move on",
  "The small copies follow, and nobody waits for them",
];
const PLAYER = /\/_astro\/mount[^/]*\.js$/;

/** Where the first thing under the docs home's drawing is on the page. */
const belowDrawing = (page: Page) =>
  page
    .getByRole("navigation", { name: "All docs pages" })
    .evaluate((list) => Math.round(list.getBoundingClientRect().top + scrollY));

/** Opens the docs home and returns where things are before and after its player arrives. */
async function mountHome(page: Page) {
  let release = () => {};
  const released = new Promise<void>((done) => {
    release = done;
  });
  await page.route(PLAYER, async (route) => {
    await released;
    await route.continue();
  });
  const requested = page.waitForRequest(PLAYER);
  await page.goto("/docs/", { waitUntil: "domcontentloaded" });
  await requested;
  await page.evaluate(() => document.fonts.ready);
  await expect(homeDrawing(page).getByRole("group", { name: "Playback" })).toHaveCount(0);
  const before = await belowDrawing(page);
  release();
  await expect(homeDrawing(page).getByRole("group", { name: "Playback" })).toBeVisible();
  await heightSettles(page);
  return { before, after: await belowDrawing(page) };
}

async function playToTheEnd(figure: Locator) {
  await figure.getByRole("button", { name: "Play from start" }).click();
  await expect(figure.getByText(/^Complete · Step/)).toBeVisible({ timeout: DEMO_TIMEOUT });
}

for (const { id, label } of docsPages) {
  test(`${id} has one title, its place in the list and its Markdown`, { tag: "@desktop" }, async ({
    page,
    request,
  }) => {
    await page.goto(`/docs/${id}/`);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveCount(1);
    const list = page.getByRole("navigation", { name: "Docs", exact: true });
    await expect(list.locator('[aria-current="page"]')).toHaveText(label);

    const alternate = page.locator('link[rel="alternate"][type="text/markdown"]');
    await expect(alternate).toHaveAttribute("href", `https://relay.steamfield.io/docs/${id}.md`);
    const markdown = await (await request.get(`/docs/${id}.md`)).text();
    const written = /^# (.*)\n/.exec(markdown)?.[1]?.replaceAll("`", "");
    await expect(title).toHaveText(written ?? "a title in the Markdown");
    // A link that only works in the repository would have no scheme here.
    const prose = markdown.replace(/^```[\s\S]*?^```$/gm, "").replace(/`[^`\n]*`/g, "");
    expect(prose.match(/\]\((?!https:|mailto:)[^)]*\)/g)).toBeNull();
  });
}

test("the docs index leads to every page and says what it's for", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.goto("/docs/");
  const rows = page.getByRole("navigation", { name: "All docs pages" }).getByRole("listitem");
  await expect(rows).toHaveCount(docsPages.length);
  for (const [index, { id, label }] of docsPages.entries()) {
    const row = rows.nth(index);
    await expect(row.getByRole("link", { name: label })).toHaveAttribute("href", `/docs/${id}/`);
    await expect(row.getByRole("paragraph")).toHaveText(/\w/);
  }
});

test("the drawing on the docs home plays, and nothing below it moves", async ({ page }) => {
  const { before, after } = await mountHome(page);
  expect(after).toBe(before);
  await playToTheEnd(homeDrawing(page));
  await expect(homeDrawing(page).getByRole("heading", { name: homeSteps[2] })).toBeVisible();
  expect(await belowDrawing(page)).toBe(before);
});

test("under reduced motion the docs home has its steps in words, and nothing below them moves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { before, after } = await mountHome(page);
  expect(after).toBe(before);
  const steps = homeDrawing(page).getByRole("listitem").getByRole("strong");
  await expect(steps).toHaveText(homeSteps);
  for (const step of await steps.all()) await expect(step).toBeVisible();
  await expect(homeDrawing(page).getByRole("button", { name: "Play from start" })).toBeHidden();
});

// Chromium logs the blocked download as an error as well as the page's explanation.
unguarded(
  "without its player the docs home keeps the drawing and its steps, and says so once",
  { tag: "@desktop" },
  async ({ page }) => {
    const explained: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("docs home")) explained.push(message.text());
    });
    await page.route(PLAYER, (route) => route.abort());
    await page.goto("/docs/");
    await expect(homeDrawing(page).getByText(homeSteps[2] ?? "")).toBeVisible();
    await expect(homeDrawing(page).locator(".relay-map > svg:visible")).toBeVisible();
    await expect(homeDrawing(page).getByRole("group", { name: "Playback" })).toHaveCount(0);
    expect(explained).toHaveLength(1);
  },
);

test("a flowchart plays", async ({ page }) => {
  await page.goto("/docs/author-guide/");
  await playToTheEnd(playable(flowcharts(page)));
});

test("a sequence plays", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/docs/author-guide/");
  await playToTheEnd(playable(sequences(page)));
});

test("a part opens the diagram inside it", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/docs/large-systems/");
  const shop = article(page).locator("[data-relay-root]").first();
  await shop.getByRole("button", { name: "Explore Background work" }).press("Enter");
  await expect(
    shop.getByRole("navigation", { name: "Diagram views" }).getByRole("heading"),
  ).toHaveText("Background work");
});

test("a link to a heading still shows it after the diagrams above it have changed height", async ({
  page,
}) => {
  await page.goto("/docs/author-guide/");
  const headings = await article(page)
    .getByRole("heading", { level: 2 })
    .evaluateAll((all) => all.map(({ id }) => id));
  await page.goto("about:blank");
  await page.goto(`/docs/author-guide/#${headings.at(-1)}`);
  await expect(playable(flowcharts(page))).toBeAttached();
  await expect(page.locator(`#${headings.at(-1)}`)).toBeInViewport();
});

test("only a page with diagrams loads Relay's player", { tag: "@desktop" }, async ({ page }) => {
  const log: string[] = [];
  page.on("request", (request) => log.push(new URL(request.url()).pathname));
  await page.route("**/docs/limits/", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    // The page may get a diagram later. What matters here is one without.
    await route.fulfill({ response, body: html.replaceAll("relay-figure", "no-figure") });
  });
  await page.goto("/docs/limits/");
  await expect(page.getByRole("button", { name: "Dark theme" })).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  // Its drawing is a still, which nothing plays.
  await page.goto("/docs/colors/");
  await expect(page.getByRole("button", { name: "Copy", exact: true }).first()).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  log.push("with diagrams");
  await page.goto("/docs/author-guide/");
  await expect(playable(sequences(page))).toBeAttached();
  const players = log.filter(
    (entry) => entry === "with diagrams" || /\/(bootstrap|explorer)[^/]*\.js$/.test(entry),
  );
  expect(players[0]).toBe("with diagrams");
  expect(players.length).toBeGreaterThan(1);
});

// Chromium logs the blocked download as an error as well as the page's explanation.
unguarded(
  "a missing player leaves its drawings readable, says so once, and the others still play",
  { tag: "@desktop" },
  async ({ page }) => {
    const explained: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("on this page can't be played")) explained.push(message.text());
    });
    await page.route(/\/_astro\/sequence[^/]*\.js$/, (route) => route.abort());
    await page.goto("/docs/author-guide/");
    await playToTheEnd(playable(flowcharts(page)));
    const sequence = sequences(page).first();
    await expect(sequence.locator(".relay-map > svg:visible")).toBeVisible();
    await expect(sequence.getByRole("group", { name: "Playback" })).toHaveCount(0);
    expect(explained).toHaveLength(1);
  },
);

test("a listing is copied as it is written", { tag: "@desktop" }, async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs/large-systems/");
  const listing = article(page).locator("pre").first();
  const button = article(page).getByRole("button", { name: "Copy", exact: true }).first();
  await expect(button).not.toHaveAttribute("data-copy-install");
  await button.click();
  await expect(article(page).getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^```mermaid\nflowchart LR\n {2}\w[\s\S]*%%@relay 1\n[\s\S]*```$/);
  expect(copied).toBe((await listing.textContent())?.trimEnd());
});

test("the button beside the install command is marked, so analytics can count it", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/docs/getting-started/");
  const marked = article(page).locator("[data-copy-install]");
  await expect(marked).toHaveCount(1);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => {
      document.title = text;
    };
  });
  await marked.click();
  await expect(page).toHaveTitle("npm install @steamfield/relay");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens the list of pages and leads to one", async ({ page }) => {
    await page.goto("/docs/author-guide/");
    const link = page.getByRole("link", { name: "Large systems", exact: true });
    await expect(link).toBeHidden();
    await page.getByText("All docs pages").click();
    await link.click();
    await expect(page).toHaveURL(/\/docs\/large-systems\/$/);
  });
});

for (const width of [320, 390, 1440])
  test(`nothing is wider than a ${width} px page`, { tag: "@desktop" }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/docs/", ...longPages]) {
      await page.goto(path);
      if (longPages.includes(path)) await expect(mounted(page)).toBeAttached();
      if (path === "/docs/")
        await expect(homeDrawing(page).getByRole("group", { name: "Playback" })).toBeVisible();
      expect(await pastTheEdge(page), path).toBe(0);
      const hidden = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
      expect(await hidden(), path).toBeLessThanOrEqual(0);
    }
  });

test("the header's and footer's links are easy to hit at 320 px", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/docs/");
  const names = { banner: ["Relay", "Docs", "Playground", "Star"], contentinfo: [] as string[] };
  names.contentinfo = [
    "Docs",
    "Playground",
    "npm",
    "GitHub",
    "Changelog",
    "MIT license",
    "Report a problem",
    "Privacy",
  ];
  for (const [role, links] of Object.entries(names) as ["banner" | "contentinfo", string[]][]) {
    const all = page.getByRole(role).getByRole("link");
    await expect(all).toHaveText(links);
    for (const link of await all.all()) {
      const box = await link.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0), links.join()).toBeGreaterThanOrEqual(24);
    }
  }
});

for (const colorScheme of ["light", "dark"] as const)
  for (const path of ["/docs/", ...longPages])
    test(`${path} has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      if (path === "/docs/")
        await expect(homeDrawing(page).getByRole("group", { name: "Playback" })).toBeVisible();
      else
        await expect(
          article(page).getByRole("button", { name: "Copy", exact: true }).first(),
        ).toBeVisible();
      if (path === "/docs/author-guide/") await expect(playable(sequences(page))).toBeAttached();
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
    });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test("the drawings, their steps in words and the menu work, and no button is dead", async ({
    page,
  }) => {
    await page.goto("/docs/author-guide/");
    const sequence = sequences(page).first();
    await expect(sequence.locator(".relay-map > svg:visible")).toBeVisible();
    const steps = sequence.getByRole("listitem").getByRole("strong");
    expect(await steps.count()).toBeGreaterThan(1);
    for (const step of await steps.all()) await expect(step).toBeVisible();
    await expect(article(page).getByRole("button")).toHaveCount(0);

    await page.getByText("All docs pages").click();
    await expect(page.getByRole("link", { name: "Large systems", exact: true })).toBeVisible();
  });
});

test.describe("the docs home without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the drawing, its steps in words and the way to every page", async ({ page }) => {
    await page.goto("/docs/");
    await expect(homeDrawing(page).locator(".relay-map > svg:visible")).toBeVisible();
    const steps = homeDrawing(page).getByRole("listitem").getByRole("strong");
    await expect(steps).toHaveText(homeSteps);
    for (const step of await steps.all()) await expect(step).toBeVisible();
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await page.getByRole("link", { name: "Get started" }).first().click();
    await expect(page).toHaveURL(/\/docs\/getting-started\/$/);
  });
});

test("agents and crawlers find every page", { tag: "@desktop" }, async ({ request }) => {
  const index = await (await request.get("/llms.txt")).text();
  const addresses = [...index.matchAll(/\]\((.*?)\)/g)].map(([, address]) => address);
  expect(addresses).toEqual(docsPages.map(({ id }) => `https://relay.steamfield.io/docs/${id}.md`));

  const everything = await (await request.get("/llms-full.txt")).text();
  for (const { id } of docsPages)
    expect(everything).toContain(await (await request.get(`/docs/${id}.md`)).text());

  expect(await (await request.get("/robots.txt")).text()).toBe(
    "User-agent: *\nAllow: /\n\nSitemap: https://relay.steamfield.io/sitemap-index.xml\n",
  );
  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, address]) => address).sort();
  const pages = ["", "privacy/", "docs/", ...docsPages.map(({ id }) => `docs/${id}/`)];
  expect(listed).toEqual(pages.map((path) => `https://relay.steamfield.io/${path}`).sort());
});

test("a page has a canonical address and a card, and the 404 page asks not to be listed", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/docs/large-systems/");
  const canonical = page.locator('link[rel="canonical"]');
  const property = (name: string) => page.locator(`meta[property="${name}"]`);
  await expect(canonical).toHaveAttribute(
    "href",
    "https://relay.steamfield.io/docs/large-systems/",
  );
  await expect(property("og:title")).toHaveAttribute("content", await page.title());
  await expect(property("og:image")).toHaveAttribute(
    "content",
    "https://relay.steamfield.io/og.png",
  );
  await page.goto("/404.html");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(canonical).toHaveCount(0);
});
