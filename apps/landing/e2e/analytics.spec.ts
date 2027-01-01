/**
 * What the site sends to PostHog, and what it leaves on a visitor's device. The site is built once
 * more here, with a test key, and served at its public address by answering the browser's requests, so
 * no request ever leaves the machine.
 */
import { readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import { devices } from "@playwright/test";
import {
  type Build,
  buildWithKey,
  clientStarts,
  expectThemeButtonWorks,
  filesIn,
  flushEvents,
  holdClient,
  openSite,
  POSTHOG,
  recordFarewells,
  recordWrites,
  removeBuild,
  SITE,
  summaryOf,
} from "./support/analytics";
import { expect, test } from "./support/test";

const app = resolve(import.meta.dirname, "..");
const KEY = "phc_test_key";

// Playwright can't answer what a page sends as it closes, so PostHog's address leads nowhere either.
test.use({ launchOptions: { args: ["--host-resolver-rules=MAP *.posthog.com ~NOTFOUND"] } });

let build: Build;

// A phone sends the same events, so these cases run once, on the desktop.
test.describe("a build with a key", { tag: "@desktop" }, () => {
  // One worker takes them all, because each worker would make a build of its own.
  test.describe.configure({ mode: "default" });
  // PostHog drops events from a browser that says it's automated.
  test.use({ userAgent: devices["Desktop Chrome"].userAgent });

  test.beforeAll(async () => {
    test.setTimeout(180_000);
    build = await buildWithKey(app, KEY);
  });

  test.afterAll(() => removeBuild(build));

  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    }),
  );

  // Written to `dist` instead, they make the server of every other test reload and drop its requests.
  test("has the manual's drawings in its own folder", async () => {
    const files = (await filesIn(build.folder)).map((file) => relative(build.folder, file));
    const themes = files.flatMap(
      (file) => file.match(/^_astro\/checkout-(\w+)\.\w+\.json$/)?.[1] ?? [],
    );
    expect(themes.sort()).toEqual(["blocks", "blueprint", "press", "switchboard", "transit"]);
  });

  test("sends one page view after the first input, without the query, hash or full referrer", async ({
    page,
    context,
  }) => {
    const visit = await openSite(context, build);
    await page.goto(`${SITE}/?email=someone@example.com&utm_source=reddit#start`, {
      referer: "https://www.google.com/search?q=secret+words",
    });
    await clientStarts(page, build);
    await flushEvents(page);
    expect(visit.sent).toEqual([]);

    await page.mouse.move(200, 200);
    await flushEvents(page);
    await expect
      .poll(() => visit.sent.map(summaryOf))
      .toEqual([
        { event: "$pageview", site: "relay", page: `${SITE}/`, referrer: "https://www.google.com" },
      ]);
    expect(visit.sent[0]?.properties).toMatchObject({
      token: KEY,
      distinct_id: "$posthog_cookieless",
      $cookieless_mode: true,
      $process_person_profile: false,
      utm_source: "reddit",
    });
    expect(JSON.stringify(visit.sent)).not.toMatch(/someone|secret|\?|#start/);
    expect(visit.unexpected).toEqual([]);
  });

  test("leaves nothing in cookies or storage", async ({ page, context }) => {
    const visit = await openSite(context, build);
    await recordWrites(page);
    await page.goto(`${SITE}/`);
    await clientStarts(page, build);
    await page.mouse.move(200, 200);
    await flushEvents(page);
    await expect.poll(() => visit.sent.length).toBe(1);

    // posthog-js writes this key and removes it at once, before it reads its own debug switch.
    expect(await page.evaluate(() => Reflect.get(window, "writes"))).toEqual(["__mplssupport__"]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    expect(await context.cookies()).toEqual([]);
  });

  test("counts a link to Playground by where it is, with the main or the middle button", async ({
    page,
    context,
  }) => {
    const visit = await openSite(context, build);
    await page.goto(`${SITE}/docs/any-page/`);
    await clientStarts(page, build);
    const inPage = page
      .getByRole("main")
      .getByRole("link", { name: "Open the playground" })
      .first();
    await inPage.click({ button: "middle" });
    await inPage.click({ button: "right" });
    await page
      .getByRole("banner")
      .getByRole("link", { name: "Playground" })
      .click({
        modifiers: ["ControlOrMeta"],
      });
    await flushEvents(page);

    await expect
      .poll(() => visit.sent.map(summaryOf))
      .toEqual([
        { event: "$pageview", site: "relay", page: `${SITE}/docs/any-page/`, referrer: "$direct" },
        {
          event: "playground_opened",
          site: "relay",
          surface: "docs",
          page: `${SITE}/docs/any-page/`,
          referrer: "$direct",
        },
        {
          event: "playground_opened",
          site: "relay",
          surface: "header",
          page: `${SITE}/docs/any-page/`,
          referrer: "$direct",
        },
      ]);
  });

  test("sends a click that leaves the page", async ({ page, context }) => {
    const visit = await openSite(context, build);
    await recordFarewells(page);
    await page.goto(`${SITE}/`);
    await clientStarts(page, build);
    await page.mouse.move(200, 200);
    await flushEvents(page);
    await expect.poll(() => visit.sent.length).toBe(1);

    await page.getByRole("banner").getByRole("link", { name: "Playground" }).click();
    await expect(page).toHaveTitle("Playground");
    const farewells = await page.evaluate(() => localStorage.getItem("farewells"));
    expect(farewells?.startsWith(`${POSTHOG}/`)).toBe(true);
  });

  test("sends a click that came before the client had loaded", async ({ page, context }) => {
    const visit = await openSite(context, build);
    const client = await holdClient(page, build);
    await page.goto(`${SITE}/`);
    await client.requested;
    await page.getByRole("banner").getByRole("link", { name: "Playground" }).click({
      button: "middle",
    });
    client.release();
    await clientStarts(page, build);
    await flushEvents(page);
    await expect
      .poll(() => visit.sent.map(({ event }) => event))
      .toEqual(["$pageview", "playground_opened"]);
  });

  test("a client that throws while it starts leaves the page alone", async ({ page, context }) => {
    const visit = await openSite(context, build);
    // PostHog listens for this event in `init`, and nothing else on the page does.
    await page.addInitScript(() => {
      const listen = window.addEventListener;
      window.addEventListener = (...args: Parameters<typeof listen>) => {
        if (args[0] !== "pageshow") return listen.apply(window, args);
        Reflect.set(window, "refused", true);
        throw new Error("No listeners today");
      };
    });
    await page.goto(`${SITE}/`);
    await page.waitForFunction(() => Reflect.get(window, "refused"));
    await expectThemeButtonWorks(page);
    // The `test` fixture fails on an error in the console.
    expect(visit.sent).toEqual([]);
  });

  test("a blocked client leaves the page alone", async ({ browser }) => {
    // Not the fixture's page: Chrome itself reports every blocked file as an error in the console.
    const visitor = await browser.newContext();
    const visit = await openSite(visitor, build);
    const page = await visitor.newPage();
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.route(build.isClient, (route) => route.abort("blockedbyclient"));
    const blocked = page.waitForEvent("requestfailed", (request) => build.isClient(request.url()));
    await page.goto(`${SITE}/`);
    await blocked;
    await expectThemeButtonWorks(page);
    expect(problems).toEqual(["Failed to load resource: net::ERR_BLOCKED_BY_CLIENT.Inspector"]);
    expect(visit.sent).toEqual([]);
    await visitor.close();
  });
});

test("the ordinary build loads and sends nothing", { tag: "@desktop" }, async ({
  page,
  baseURL,
}) => {
  const scripts: Promise<string>[] = [];
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(`${baseURL}/`)) elsewhere.push(request.url());
  });
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.text());
  });
  await page.goto("/");
  await page.mouse.move(200, 200);
  await expectThemeButtonWorks(page);
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));

  expect(scripts.length).toBeGreaterThan(0);
  expect((await Promise.all(scripts)).filter((script) => script.includes(POSTHOG))).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test("Playground never mentions PostHog", { tag: "@desktop" }, async () => {
  const files = await filesIn(join(app, "dist/playground"));
  expect(files.map((file) => extname(file))).toContain(".js");
  const texts = await Promise.all(files.map((file) => readFile(file, "latin1")));
  expect(files.filter((_, index) => /posthog/i.test(texts[index] ?? ""))).toEqual([]);
});
