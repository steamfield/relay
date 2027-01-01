/** The search over the docs: how it opens, what it finds, and what it says while it can't answer. */
import AxeBuilder from "@axe-core/playwright";
import { type Page, type Route, test as unguarded } from "@playwright/test";
import { pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const PAGEFIND = "**/pagefind/pagefind.js*";
const IDLE = "Search the docs by a word, a command or an error code.";
const FAILED = "The search didn't load. Check your connection and try again.";

const button = (page: Page) => page.getByRole("banner").getByRole("button", { name: "Search" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Search the docs" });
const field = (page: Page) => dialog(page).getByRole("combobox", { name: "Search the docs" });
const message = (page: Page) => dialog(page).getByRole("status");
const options = (page: Page) => dialog(page).getByRole("option");
const chosen = (page: Page) => dialog(page).getByRole("option", { selected: true });
/** The results from one page of the docs. */
const guide = (page: Page, name: string) => dialog(page).getByRole("group", { name, exact: true });

async function openSearch(page: Page, path = "/docs/limits/") {
  await page.goto(path);
  await button(page).click();
  await expect(field(page)).toBeFocused();
}

async function search(page: Page, query: string) {
  await field(page).fill(query);
  await expect(message(page)).toHaveText(/^(Found on|No results)/);
}

/** Keeps every request for `files` waiting. Returns how many there are, and what lets them go. */
async function hold(page: Page, files: string) {
  const waiting: Route[] = [];
  let isHolding = true;
  await page.route(files, (route) => {
    if (!isHolding) return route.continue();
    waiting.push(route);
  });
  return {
    count: () => waiting.length,
    /** From here on the files arrive, and the ones that wait still do. */
    stopHolding: () => {
      isHolding = false;
    },
    release: () => Promise.all(waiting.splice(0).map((route) => route.continue())),
  };
}

test("a word leads from the landing page to its section in the docs", async ({ page }) => {
  await openSearch(page, "/");
  await search(page, "contrast");
  const colors = guide(page, "Use your own colors");
  await expect(colors.getByRole("option").first()).toHaveAttribute("href", "/docs/colors/");
  const section = colors.getByRole("option", { name: /^What the warnings mean/ });
  await expect(section.locator("mark")).toHaveText("W_CONTRAST");
  await section.click();
  await expect(page).toHaveURL(/\/docs\/colors\/#what-the-warnings-mean$/);
  await expect(page.getByRole("heading", { name: "What the warnings mean" })).toBeInViewport();
});

test("a result on the page you are on closes the search and shows its heading", async ({
  page,
}) => {
  await openSearch(page, "/docs/colors/");
  await search(page, "contrast");
  await dialog(page)
    .getByRole("option", { name: /^What the warnings mean/ })
    .click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole("heading", { name: "What the warnings mean" })).toBeInViewport();
});

for (const { keys, path } of [
  { keys: "Meta+k", path: "/" },
  { keys: "Control+k", path: "/docs/" },
  { keys: "/", path: "/404.html" },
])
  test(`${keys} opens it on ${path}, and Escape leaves the keyboard at the button`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto(path);
    await expect(button(page)).toBeVisible();
    await page.keyboard.press(keys);
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(button(page)).toBeFocused();
  });

test("Escape goes back to the link the keyboard was on", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/docs/limits/");
  await expect(button(page)).toBeVisible();
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Changelog" });
  await link.focus();
  await page.keyboard.press("/");
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
});

test("a slash typed in the page's editor stays there", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/docs/author-guide/");
  const editor = page.getByRole("article").getByRole("textbox").first();
  await expect(editor).toBeEditable();
  const before = await editor.inputValue();
  await editor.press("End");
  await page.keyboard.press("/");
  await expect(editor).toHaveValue(/\//);
  expect((await editor.inputValue()).length).toBe(before.length + 1);
  await expect(dialog(page)).toBeHidden();
});

test("arrow keys go through the results and around, and Enter follows one", {
  tag: "@desktop",
}, async ({ page }) => {
  await openSearch(page);
  await search(page, "W_CONTRAST");
  await expect(field(page)).toHaveAttribute("aria-expanded", "true");
  const isChosen = async (index: number) => {
    const option = options(page).nth(index);
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect(chosen(page)).toHaveCount(1);
    await expect(field(page)).toHaveAttribute(
      "aria-activedescendant",
      (await option.getAttribute("id")) ?? "an id",
    );
  };
  await isChosen(0);
  await page.keyboard.press("ArrowUp");
  await isChosen((await options(page).count()) - 1);
  await expect(chosen(page)).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowDown");
  await isChosen(0);
  await page.keyboard.press("ArrowDown");
  await isChosen(1);
  const href = (await chosen(page).getAttribute("href")) ?? "";
  expect(href).toMatch(/^\/docs\/colors\/#/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("the result under the pointer is the one Enter follows", { tag: "@desktop" }, async ({
  page,
}) => {
  await openSearch(page);
  await search(page, "W_CONTRAST");
  await options(page).nth(2).hover();
  await expect(options(page).nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(chosen(page)).toHaveCount(1);
});

test("code counts, and the words of drawings, page lists and links around a guide don't", {
  tag: "@desktop",
}, async ({ page }) => {
  await openSearch(page);
  await search(page, "rehypeStringify");
  await expect(guide(page, "Publish on your site")).toBeVisible();
  // These are only in the source of a drawing, and in a file with one.
  await search(page, '"Scanned pages"');
  await expect(guide(page, "Write a Relay diagram")).toBeVisible();
  await search(page, '"The API saves it"');
  await expect(guide(page, "Get started")).toBeVisible();
  // Every page lists this one, and only its own title counts. Quotes ask for the exact words.
  await search(page, '"Support and limits"');
  await expect(dialog(page).getByRole("group")).toHaveCount(1);
  await expect(options(page).first()).toHaveAttribute("href", "/docs/limits/");
  // Several guides' drawings say this in words, and one sentence in the reference does.
  await search(page, '"goes to"');
  await expect(dialog(page).getByRole("group")).toHaveCount(1);
  await expect(guide(page, "Language reference")).toBeVisible();
  await search(page, '"Edit on GitHub"');
  await expect(message(page)).toHaveText('No results for “"Edit on GitHub"”');
});

test("markup in a query or a guide is shown as it is written", { tag: "@desktop" }, async ({
  page,
}) => {
  await openSearch(page);
  await search(page, "<kubernetes>");
  await expect(message(page)).toHaveText("No results for “<kubernetes>”");
  await search(page, "<br/>");
  await expect(dialog(page).locator("mark").filter({ hasText: "<br/>" }).first()).toBeVisible();
});

test("nothing found offers the docs home", { tag: "@desktop" }, async ({ page }) => {
  await openSearch(page);
  await search(page, "<kubernetes>");
  await expect(options(page)).toHaveCount(0);
  await dialog(page).getByRole("link", { name: "Go to the docs home" }).click();
  await expect(page).toHaveURL(/\/docs\/$/);
});

test("an emptied field and one with only spaces ask for nothing", { tag: "@desktop" }, async ({
  page,
}) => {
  await openSearch(page);
  for (const nothing of ["", "   "]) {
    await search(page, "contrast");
    await expect(options(page).first()).toBeVisible();
    await field(page).fill(nothing);
    await expect(message(page)).toHaveText(IDLE);
    await expect(options(page)).toHaveCount(0);
    await expect(field(page)).toHaveAttribute("aria-expanded", "false");
    await expect(dialog(page).getByRole("link", { name: "Go to the docs home" })).toBeHidden();
  }
});

test("a late answer to an older query doesn't replace the newer one", { tag: "@desktop" }, async ({
  page,
}) => {
  await openSearch(page);
  const texts = await hold(page, "**/pagefind/fragment/*");
  await field(page).fill("rehypeStringify");
  await expect.poll(texts.count).toBe(1);
  texts.stopHolding();
  await search(page, "W_COLORS");
  const answer = await options(page).allTextContents();
  expect(answer.join()).toContain("W_COLORS");

  const late = page.waitForEvent("requestfinished", (request) =>
    request.url().includes("/fragment/"),
  );
  await texts.release();
  await late;
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  expect(await options(page).allTextContents()).toEqual(answer);
});

test("nothing of the search loads before it is opened", { tag: "@desktop" }, async ({ page }) => {
  const log: string[] = [];
  page.on("request", (request) => log.push(new URL(request.url()).pathname));
  await page.goto("/docs/colors/");
  await button(page).hover();
  await button(page).focus();
  await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  log.push("opened");
  await button(page).click();
  await search(page, "contrast");
  const loaded = log.filter((entry) => entry === "opened" || entry.startsWith("/pagefind/"));
  expect(loaded.slice(0, 2)).toEqual(["opened", "/pagefind/pagefind.js"]);
});

test("the first search says that it is loading, and Enter waits for its answer", async ({
  page,
}) => {
  await page.goto("/");
  const code = await hold(page, PAGEFIND);
  await button(page).click();
  await field(page).fill("contrast");
  await expect(message(page)).toHaveText("Loading the search…");
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await code.release();
  await expect(page).toHaveURL(/\/docs\/colors\/$/);
});

// Chromium and Pagefind log the blocked download as well as the page's explanation.
for (const { missing, files } of [
  { missing: "the search's code", files: PAGEFIND },
  { missing: "the index", files: "**/pagefind/pagefind-entry.json*" },
  { missing: "a piece of the index", files: "**/pagefind/index/*" },
  { missing: "a page's text", files: "**/pagefind/fragment/*" },
])
  unguarded(
    `without ${missing} it says so once and can try again`,
    { tag: "@desktop" },
    async ({ page }) => {
      const explained: string[] = [];
      page.on("console", (entry) => {
        if (entry.text().includes("The docs search failed")) explained.push(entry.text());
      });
      await page.route(files, (route) => route.abort());
      // A piece of the index can also go missing with the connection, and then nothing arrives.
      if (files.includes("/index/"))
        await page.route("**/pagefind/pagefind-entry.json*", (route) =>
          route.request().url().includes("?ts=") ? route.continue() : route.abort(),
        );
      await openSearch(page);
      await field(page).fill("contrast");
      await expect(message(page)).toHaveText(FAILED);
      await field(page).fill("contrasts");
      await expect(message(page)).toHaveText(FAILED);
      expect(explained).toHaveLength(1);

      await page.unrouteAll();
      await dialog(page).getByRole("button", { name: "Try again" }).click();
      await expect(guide(page, "Use your own colors")).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expect(dialog(page).getByRole("button", { name: "Try again" })).toBeHidden();
    },
  );

test("a press beside it closes it, and selecting the query out to there doesn't", {
  tag: "@desktop",
}, async ({ page }) => {
  await openSearch(page);
  await field(page).fill("contrast");
  const box = await field(page).boundingBox();
  if (!box) throw new Error("The search field isn't showing.");
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(20, box.y);
  await page.mouse.up();
  await expect(dialog(page)).toBeVisible();
  await page.mouse.click(20, 400);
  await expect(dialog(page)).toBeHidden();
});

for (const width of [320, 390, 640, 1024, 1440])
  test(`fits a ${width} px page, over its header`, { tag: "@desktop" }, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/docs/limits/");
    const mark = await button(page).boundingBox();
    expect(Math.min(mark?.width ?? 0, mark?.height ?? 0)).toBeGreaterThanOrEqual(44);
    expect(await pastTheEdge(page)).toBe(0);

    await button(page).click();
    await search(page, "step");
    expect(await pastTheEdge(page)).toBe(0);
    const isCovered = await page.getByRole("banner").evaluate((header) => {
      const { width, height } = header.getBoundingClientRect();
      return [0.02, 0.5, 0.98].every(
        (share) => !header.contains(document.elementFromPoint(width * share, height / 2)),
      );
    });
    expect(isCovered).toBe(true);
    await expect(dialog(page).getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
    // The list scrolls by itself, and the page behind it stays.
    await options(page).first().hover();
    await page.mouse.wheel(0, 20_000);
    await expect(options(page).last()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();
  });

for (const colorScheme of ["light", "dark"] as const)
  test(`has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await openSearch(page);
    await search(page, "contrast");
    const { violations } = await new AxeBuilder({ page })
      .include("[data-search]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("there is no button that couldn't work", { tag: "@desktop" }, async ({ page }) => {
    await page.goto("/docs/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Docs" })).toBeVisible();
    await expect(button(page)).toBeHidden();
    await expect(dialog(page)).toBeHidden();
  });
});
