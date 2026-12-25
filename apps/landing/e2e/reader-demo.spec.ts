/** The reader's guide: a visitor edits a Markdown document, and Relay's reader shows it. */
import AxeBuilder from "@axe-core/playwright";
import { type Page, test as unguarded } from "@playwright/test";
import { heightSettles, pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const GUIDE = "/docs/reader/";
/** The reader, and what it loads to draw a document. */
const READER = /\/_astro\/reader\.[^/]*\.js$/;
const RENDERER = /\/_astro\/render\.[^/]*\.js$/;
const UNLOADED = "The reader didn’t load, so your edits aren’t being shown.";

const file = (page: Page) => page.getByRole("textbox", { name: "refunds.md" });
const document = (page: Page) => page.getByRole("region", { name: "refunds.md in the reader" });
const title = (page: Page) => document(page).getByRole("heading", { name: "Refund a customer" });
const playback = (page: Page) => document(page).getByRole("group", { name: "Playback" });
const note = (page: Page) => page.locator("[data-reader-demo] [data-note]");
const still = (page: Page) => page.locator("[data-reader-still]");
const drawnLive = (page: Page) => page.locator("[data-reader-live] .relay-stage");

/** Opens the guide and waits until the live reader shows the document. */
async function open(page: Page) {
  await page.goto(GUIDE);
  await expect(drawnLive(page)).toBeVisible();
}

async function replace(page: Page, from: string, to: string) {
  const text = await file(page).inputValue();
  expect(text).toContain(from);
  await file(page).fill(text.replace(from, to));
}

/** Holds back the files that match until `release`. */
async function hold(page: Page, files: RegExp) {
  let release = () => {};
  const released = new Promise<void>((done) => {
    release = done;
  });
  await page.route(files, async (route) => {
    await released;
    await route.continue();
  });
  return { requested: page.waitForRequest(files), release };
}

/** Where the guide goes on after the demo. */
const belowDemo = (page: Page) =>
  page
    .getByRole("heading", { name: "Add it to a page" })
    .evaluate((heading) => Math.round(heading.getBoundingClientRect().top + scrollY));

test("an edit shows in the reader, which is the only document left on the page", async ({
  page,
}) => {
  await open(page);
  await expect(title(page)).toHaveCount(1);
  await expect(playback(page)).toHaveCount(1);
  await replace(page, "needs no approval", "is paid at once");
  await expect(document(page).getByRole("listitem").first()).toHaveText(
    "A refund under $50 is paid at once.",
  );
  await replace(page, "bank[Bank]", "bank[Card company]");
  await expect(document(page).locator("[data-node='bank']:visible")).toContainText("Card company");
  await expect(title(page)).toHaveCount(1);
  await expect(playback(page)).toHaveCount(1);
  expect(await pastTheEdge(page)).toBe(0);
});

test("the live document takes the published one's place without moving what follows", async ({
  page,
}) => {
  const reader = await hold(page, READER);
  await page.goto(GUIDE);
  await reader.requested;
  await expect(title(page)).toBeVisible();
  await expect(playback(page)).toBeVisible();
  await page.evaluate(() => window.document.fonts.ready);
  await heightSettles(page);
  const before = await belowDemo(page);
  reader.release();
  await expect(drawnLive(page)).toBeVisible();
  await heightSettles(page);
  await expect(still(page)).toHaveCount(0);
  expect(await belowDemo(page)).toBe(before);
});

test("a story started before the reader arrives goes on until the first edit", async ({ page }) => {
  const reader = await hold(page, READER);
  await page.goto(GUIDE);
  await reader.requested;
  await playback(page).getByRole("button", { name: "Send" }).click();
  const step = document(page).getByRole("heading", { name: "The bank sends the money back" });
  await expect(step).toBeVisible();
  reader.release();
  await expect(drawnLive(page)).toBeAttached();
  await expect(step).toBeVisible();
  await replace(page, "Refund a customer", "Pay a customer back");
  await expect(document(page).getByRole("heading", { name: "Pay a customer back" })).toBeVisible();
  await expect(playback(page)).toHaveCount(1);
});

test("the drawing follows the page's theme", { tag: "@desktop" }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  const name = drawnLive(page).locator("svg:visible [data-node='bank'] text").first();
  await expect(name).toHaveCSS("fill", "rgb(18, 24, 22)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(name).toHaveCSS("fill", "rgb(237, 243, 240)");
  await replace(page, "bank[Bank]", "bank[Card company]");
  await expect(name).toHaveText("Card company");
  await expect(name).toHaveCSS("fill", "rgb(237, 243, 240)");
});

test("a broken diagram says what is wrong in its place, and the rest stays readable", async ({
  page,
}) => {
  await open(page);
  await replace(page, "%%@send support -> refunds", "%%@send support -> refund");
  await expect(document(page).getByText(/^Line 15 · Unknown node refund\./)).toBeVisible();
  await expect(title(page)).toBeVisible();
  await expect(document(page).getByRole("listitem").first()).toBeVisible();
  await expect(note(page)).toBeHidden();
  expect(await pastTheEdge(page)).toBe(0);
  await replace(page, "%%@send support -> refund ", "%%@send support -> refunds ");
  await expect(document(page).getByText(/Unknown node/)).toHaveCount(0);
  await expect(playback(page)).toBeVisible();
});

for (const { what, text } of [
  { what: "an emptied file", text: "" },
  { what: "a file with only blank lines", text: "\n  \n" },
])
  test(`${what} is refused in Relay's words, and new text shows again`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await open(page);
    await file(page).fill(text);
    await expect(note(page)).toContainText("Expected nonempty Markdown.");
    await expect(title(page)).toBeVisible();
    await file(page).fill("# Returns\n\nSend it back.");
    await expect(document(page)).toHaveText(/^\s*Returns\s*Send it back\.\s*$/);
    await expect(note(page)).toBeHidden();
  });

test("HTML in the Markdown shows as text", { tag: "@desktop" }, async ({ page }) => {
  await open(page);
  const html = "<b>Bold</b> <img src=x onerror=\"document.title='run'\">";
  await file(page).fill(html);
  await expect(document(page)).toHaveText(html);
  await expect(document(page).locator("b, img")).toHaveCount(0);
  await expect(page).not.toHaveTitle("run");
});

test("an edit while the document is being drawn replaces it without a word", async ({ page }) => {
  const renderer = await hold(page, RENDERER);
  await page.goto(GUIDE);
  await renderer.requested;
  const said = await note(page).evaluateHandle((box) => {
    const messages: string[] = [];
    new MutationObserver(() => messages.push(box.textContent ?? "")).observe(box, {
      subtree: true,
      childList: true,
    });
    return messages;
  });
  const updated = page.waitForFunction(
    () => window.document.querySelector("[data-reader-live] h2")?.textContent === "Second",
  );
  await replace(page, "Refund a customer", "Second");
  // Past the pause after typing, so both updates wait for the same file.
  await page.waitForTimeout(700);
  renderer.release();
  await updated;
  await expect(drawnLive(page)).toBeVisible();
  await expect(document(page).getByRole("heading", { name: "Second" })).toBeVisible();
  expect((await said.jsonValue()).filter((message) => message.trim() !== "")).toEqual([]);
});

test("the reader loads when the visitor comes near", { tag: "@desktop" }, async ({ page }) => {
  const log: string[] = [];
  page.on("request", (request) => READER.test(request.url()) && log.push("reader"));
  await page.goto(`${GUIDE}#content-security-policy`);
  // The published drawing is playable, so the page's scripts have run.
  await expect(playback(page)).toBeAttached();
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  log.push("scroll");
  await file(page).scrollIntoViewIfNeeded();
  await expect(drawnLive(page)).toBeVisible();
  expect(log).toEqual(["scroll", "reader"]);
});

test("leaving closes the reader, unless the browser keeps the page", { tag: "@desktop" }, async ({
  page,
}) => {
  const leave = (persisted: boolean) =>
    page.evaluate(
      (kept) => void dispatchEvent(new PageTransitionEvent("pagehide", { persisted: kept })),
      persisted,
    );
  await open(page);
  await leave(true);
  await expect(title(page)).toBeVisible();
  await replace(page, "Refund a customer", "Pay a customer back");
  await expect(document(page).getByRole("heading", { name: "Pay a customer back" })).toBeVisible();
  await leave(false);
  await expect(document(page)).toHaveText("");
});

for (const colorScheme of ["light", "dark"] as const)
  test(`the demo has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page);
    const violations = async () => {
      const found = await new AxeBuilder({ page })
        .include("[data-reader-demo]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      return found.violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]);
    };
    expect(await violations()).toEqual([]);
    await replace(page, "%%@send support -> refunds", "%%@send support -> refund");
    await expect(document(page).getByText(/Unknown node refund\./)).toBeVisible();
    expect(await violations()).toEqual([]);
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the published document is there, and the file can't be edited", async ({ page }) => {
    await page.goto(GUIDE);
    await expect(title(page)).toBeVisible();
    await expect(document(page).getByRole("listitem").first()).toContainText("needs no approval");
    await expect(document(page).locator("[data-node='bank']:visible")).toContainText("Bank");
    await expect(page.getByText(/^The reader needs scripts\./)).toBeVisible();
    await expect(page.getByText(/^Edit the Markdown\./)).toBeHidden();
    await expect(file(page)).not.toBeEditable();
  });
});

// Chromium logs the blocked download as an error of its own.
for (const { what, files } of [
  { what: "the reader", files: READER },
  { what: "what the reader draws with", files: RENDERER },
])
  unguarded(
    `without ${what} the published document stays, and it is said once`,
    { tag: "@desktop" },
    async ({ page }) => {
      const logged: string[] = [];
      page.on("console", (message) => {
        if (message.text().includes("reader couldn't run")) logged.push(message.text());
      });
      await page.route(files, (route) => route.abort());
      await page.goto(GUIDE);
      await expect(note(page)).toContainText(UNLOADED);
      await replace(page, "Refund a customer", "Second");
      // Past the pause after typing, so the edit has been tried as well.
      await page.waitForTimeout(700);
      await expect(title(page)).toBeVisible();
      await expect(playback(page)).toHaveCount(1);
      await expect(note(page)).toContainText(UNLOADED);
      expect(logged).toHaveLength(1);
    },
  );
