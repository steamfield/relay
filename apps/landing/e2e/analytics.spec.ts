/**
 * What the site sends to PostHog, and what it leaves on a visitor's device. The site is built once
 * more here, with a test key, and served at its public address by answering the browser's requests, so
 * no request ever leaves the machine.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import {
  type BrowserContext,
  devices,
  type Page,
  type Request,
  type Route,
} from "@playwright/test";
import { setTabHidden } from "./support/diagram";
import { expect, test } from "./support/test";

const app = resolve(import.meta.dirname, "..");
const SITE = "https://relay.steamfield.io";
const POSTHOG = "https://us.i.posthog.com";
const KEY = "phc_test_key";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

/** The part of a PostHog event these tests read. */
type Sent = { event: string; properties: Record<string, unknown> };

// Playwright can't answer what a page sends as it closes, so PostHog's address leads nowhere either.
test.use({ launchOptions: { args: ["--host-resolver-rules=MAP *.posthog.com ~NOTFOUND"] } });

/** The folder of the build with a key, and the one file in it that holds posthog-js. */
let site = "";
let clientFile = "";

// A phone sends the same events, so these cases run once, on the desktop.
test.describe("a build with a key", { tag: "@desktop" }, () => {
  // PostHog drops events from a browser that says it's automated.
  test.use({ userAgent: devices["Desktop Chrome"].userAgent });

  test.beforeAll(async () => {
    test.setTimeout(180_000);
    // Inside the app, because the build loads packages from the folder it writes to.
    const caches = join(app, ".astro-cache");
    await mkdir(caches, { recursive: true });
    site = await mkdtemp(join(caches, "analytics-"));
    await promisify(execFile)("npx", ["astro", "build", "--outDir", site], {
      cwd: app,
      env: { ...process.env, PUBLIC_POSTHOG_KEY: KEY },
    });
    clientFile = await findClient(site);
  });

  test.afterAll(() => rm(site, { recursive: true, force: true }));

  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    }),
  );

  test("sends one page view after the first input, without the query, hash or full referrer", async ({
    page,
    context,
  }) => {
    const visit = await openSite(context);
    await page.goto(`${SITE}/?email=someone@example.com&utm_source=post#start`, {
      referer: "https://www.google.com/search?q=secret+words",
    });
    await clientStarts(page);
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
    });
    expect(JSON.stringify(visit.sent)).not.toMatch(/someone|utm_source|secret|#start/);
    expect(visit.unexpected).toEqual([]);
  });

  test("leaves nothing in cookies or storage", async ({ page, context }) => {
    const visit = await openSite(context);
    await recordWrites(page);
    await page.goto(`${SITE}/`);
    await clientStarts(page);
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
    const visit = await openSite(context);
    await page.goto(`${SITE}/docs/any-page/`);
    await clientStarts(page);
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
    const visit = await openSite(context);
    await recordFarewells(page);
    await page.goto(`${SITE}/`);
    await clientStarts(page);
    await page.mouse.move(200, 200);
    await flushEvents(page);
    await expect.poll(() => visit.sent.length).toBe(1);

    await page.getByRole("banner").getByRole("link", { name: "Playground" }).click();
    await expect(page).toHaveTitle("Playground");
    const farewells = await page.evaluate(() => localStorage.getItem("farewells"));
    expect(farewells?.startsWith(`${POSTHOG}/`)).toBe(true);
  });

  test("sends a click that came before the client had loaded", async ({ page, context }) => {
    const visit = await openSite(context);
    const client = await holdClient(page);
    await page.goto(`${SITE}/`);
    await client.requested;
    await page.getByRole("banner").getByRole("link", { name: "Playground" }).click({
      button: "middle",
    });
    client.release();
    await clientStarts(page);
    await flushEvents(page);
    await expect
      .poll(() => visit.sent.map(({ event }) => event))
      .toEqual(["$pageview", "playground_opened"]);
  });

  test("a client that throws while it starts leaves the page alone", async ({ page, context }) => {
    const visit = await openSite(context);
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
    const visit = await openSite(visitor);
    const page = await visitor.newPage();
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.route(isClient, (route) => route.abort("blockedbyclient"));
    const blocked = page.waitForEvent("requestfailed", (request) => isClient(request.url()));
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

/** Every file below `folder`. */
async function filesIn(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The name of the one script in `folder` that knows PostHog's address. */
async function findClient(folder: string): Promise<string> {
  const names: string[] = [];
  for (const file of await filesIn(folder)) {
    if (extname(file) !== ".js") continue;
    if ((await readFile(file, "utf8")).includes(POSTHOG)) names.push(basename(file));
  }
  expect(names, "scripts with PostHog's address").toHaveLength(1);
  return names[0] ?? "";
}

const isClient = (url: string | URL) => String(url).endsWith(`/${clientFile}`);

/** Answers every request of `context`: the site from the build, and PostHog by noting what it got. */
async function openSite(context: BrowserContext) {
  const visit = { sent: [] as Sent[], unexpected: [] as string[] };
  await context.route("**/*", async (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === SITE) return servePath(route, pathname);
    if (origin !== POSTHOG) {
      visit.unexpected.push(request.url());
      return route.abort();
    }
    visit.sent.push(...eventsIn(request));
    return route.fulfill({ json: { status: 1 }, headers: { "access-control-allow-origin": "*" } });
  });
  return visit;
}

/** The built file. Any docs address gets the landing page, whose content has a link to Playground. */
function servePath(route: Route, pathname: string): Promise<void> {
  if (pathname === "/playground/")
    return route.fulfill({ contentType: "text/html", body: "<title>Playground</title>" });
  const isPage = pathname === "/" || pathname.startsWith("/docs/");
  const file = isPage ? "index.html" : pathname;
  return route.fulfill({ path: join(site, file), contentType: TYPES[extname(file)] });
}

/** The events in one request, which PostHog sends as a compressed batch. */
function eventsIn(request: Request): Sent[] {
  const body = request.postDataBuffer();
  if (!body) return [];
  const isGzip = body[0] === 0x1f && body[1] === 0x8b;
  return JSON.parse((isGzip ? gunzipSync(body) : body).toString("utf8")).batch;
}

/** What an event says about the visit. An event without a surface has none here either. */
function summaryOf({ event, properties }: Sent) {
  const { site: name, surface, $current_url: page, $referrer: referrer } = properties;
  return { event, site: name, ...(surface ? { surface } : {}), page, referrer };
}

/** Resolves once the page's own import of the client has run. Importing it again gives the same one. */
async function clientStarts(page: Page): Promise<void> {
  // As text, or the test runner would turn the import into one of its own.
  await page.evaluate(`import('/_astro/${clientFile}').then(() => null)`);
}

/** PostHog sends what it has gathered when the tab is hidden, instead of after a few seconds. */
async function flushEvents(page: Page): Promise<void> {
  await setTabHidden(page, true);
  await setTabHidden(page, false);
}

/** Keeps the client from arriving until `release`. `requested` resolves when the page asks for it. */
async function holdClient(page: Page) {
  let release = () => {};
  const released = new Promise<void>((done) => {
    release = done;
  });
  const requested = page.waitForRequest((request) => isClient(request.url()));
  await page.route(isClient, async (route) => {
    await released;
    await route.fallback();
  });
  return { requested, release };
}

/** Notes every write to storage or cookies from here on, in `window.writes`, even one undone at once. */
function recordWrites(page: Page) {
  return page.addInitScript(() => {
    const writes: string[] = [];
    Reflect.set(window, "writes", writes);
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      writes.push(key);
      setItem.call(this, key, value);
    };
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    Object.defineProperty(document, "cookie", {
      get: () => cookie?.get?.call(document),
      set: (value: string) => {
        writes.push(value);
        cookie?.set?.call(document, value);
      },
    });
  });
}

/** Notes where a page sends its last events as it closes, for the next page to read. Sends nothing. */
function recordFarewells(page: Page) {
  return page.addInitScript(() => {
    navigator.sendBeacon = (url) => {
      localStorage.setItem("farewells", String(url));
      return true;
    };
  });
}

async function expectThemeButtonWorks(page: Page): Promise<void> {
  const button = page.getByRole("button", { name: "Dark theme" });
  const before = await button.getAttribute("aria-pressed");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
}
