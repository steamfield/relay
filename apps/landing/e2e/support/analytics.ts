/** Builds the site with a test key, serves it at its public address, and notes what it sends. */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import { type BrowserContext, expect, type Page, type Request, type Route } from "@playwright/test";
import { setTabHidden } from "./diagram";

export const SITE = "https://relay.steamfield.io";
export const POSTHOG = "https://us.i.posthog.com";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

/** The part of a PostHog event these tests read. */
type Sent = { event: string; properties: Record<string, unknown> };

/** A build of the site, and the one file in it that holds posthog-js. */
export type Build = {
  folder: string;
  clientFile: string;
  isClient: (url: string | URL) => boolean;
};

/** Builds the app with a PostHog key. Remove it with `removeBuild`. */
export async function buildWithKey(app: string, key: string): Promise<Build> {
  // Inside the app, because the build loads packages from the folder it writes to.
  const caches = join(app, ".astro-cache");
  await mkdir(caches, { recursive: true });
  const folder = await mkdtemp(join(caches, "analytics-"));
  await promisify(execFile)("npx", ["astro", "build", "--outDir", folder], {
    cwd: app,
    env: { ...process.env, PUBLIC_POSTHOG_KEY: key },
  });
  const clientFile = await findClient(folder);
  return { folder, clientFile, isClient: (url) => String(url).endsWith(`/${clientFile}`) };
}

/** Deletes what `buildWithKey` wrote. */
export const removeBuild = ({ folder }: Build) => rm(folder, { recursive: true, force: true });

/** Every file below `folder`. */
export async function filesIn(folder: string): Promise<string[]> {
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

/** Answers every request of `context`: the site from the build, and PostHog by noting what it got. */
export async function openSite(context: BrowserContext, build: Build) {
  const visit = { sent: [] as Sent[], unexpected: [] as string[] };
  await context.route("**/*", async (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === SITE) return servePath(route, build.folder, pathname);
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
function servePath(route: Route, folder: string, pathname: string): Promise<void> {
  if (pathname === "/playground/")
    return route.fulfill({ contentType: "text/html", body: "<title>Playground</title>" });
  const isPage = pathname === "/" || pathname.startsWith("/docs/");
  const file = isPage ? "index.html" : pathname;
  return route.fulfill({ path: join(folder, file), contentType: TYPES[extname(file)] });
}

/** The events in one request, which PostHog sends as a compressed batch. */
function eventsIn(request: Request): Sent[] {
  const body = request.postDataBuffer();
  if (!body) return [];
  const isGzip = body[0] === 0x1f && body[1] === 0x8b;
  return JSON.parse((isGzip ? gunzipSync(body) : body).toString("utf8")).batch;
}

/** What an event says about the visit. An event without a surface has none here either. */
export function summaryOf({ event, properties }: Sent) {
  const { site: name, surface, $current_url: page, $referrer: referrer } = properties;
  return { event, site: name, ...(surface ? { surface } : {}), page, referrer };
}

/** Resolves once the page's own import of the client has run. Importing it again gives the same one. */
export async function clientStarts(page: Page, { clientFile }: Build): Promise<void> {
  // As text, or the test runner would turn the import into one of its own.
  await page.evaluate(`import('/_astro/${clientFile}').then(() => null)`);
}

/** PostHog sends what it has gathered when the tab is hidden, instead of after a few seconds. */
export async function flushEvents(page: Page): Promise<void> {
  await setTabHidden(page, true);
  await setTabHidden(page, false);
}

/** Keeps the client from arriving until `release`. `requested` resolves when the page asks for it. */
export async function holdClient(page: Page, { isClient }: Build) {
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
export function recordWrites(page: Page) {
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
export function recordFarewells(page: Page) {
  return page.addInitScript(() => {
    navigator.sendBeacon = (url) => {
      localStorage.setItem("farewells", String(url));
      return true;
    };
  });
}

/** The page's own scripts still run: the theme button changes the theme. */
export async function expectThemeButtonWorks(page: Page): Promise<void> {
  const button = page.getByRole("button", { name: "Dark theme" });
  const before = await button.getAttribute("aria-pressed");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
}
