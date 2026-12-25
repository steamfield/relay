/** The colors guide's drawing, which a reader puts in their own colors. */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import { pastTheEdge } from "./support/measure";
import { expect, test } from "./support/test";

const GUIDE = "/docs/colors/";
/** The compiler and the code around it, which only a change of color loads. */
const COMPILER = /\/_astro\/compile\.[^/]*\.js$/;

const drawing = (page: Page) => page.getByRole("img", { name: /^Shop sends an order to Orders/ });
const palette = (page: Page, name: "Blue" | "Sand" | "Plum" | "Relay’s") =>
  page.getByRole("radio", { name, exact: true });
const field = (page: Page, role: "action" | "store" | "later" | "line") =>
  page.getByRole("textbox", { name: new RegExp(`^${role}\\b`) });
const printed = (page: Page) => page.getByRole("region", { name: "The colors object" });
const themeButton = (page: Page) => page.getByRole("button", { name: "Dark theme" });
const advice = (page: Page) => page.locator("[data-colors-demo]").getByRole("status");

/** What a reader sees of the palette in the drawing on screen. */
function paints(page: Page) {
  return drawing(page).evaluate((host) => {
    const painted = (selector: string, property: "fill" | "stroke") => {
      const shown = [...host.querySelectorAll(`.relay-map svg ${selector}`)].find(
        (element) => element.getClientRects().length > 0,
      );
      return shown && getComputedStyle(shown)[property];
    };
    return {
      paper: getComputedStyle(host).backgroundColor,
      action: painted('[data-stroke="action"]', "stroke"),
      store: painted('[data-fill="store"]', "fill"),
      later: painted('[data-fill="later"]', "fill"),
      withoutWaiting: painted('[data-stroke="laterLine"]', "stroke"),
    };
  });
}

const inBlue = {
  light: {
    paper: "rgb(233, 241, 251)",
    action: "rgb(166, 60, 6)",
    store: "rgb(169, 214, 138)",
    later: "rgb(203, 184, 255)",
  },
  dark: {
    paper: "rgb(16, 28, 58)",
    action: "rgb(255, 168, 115)",
    store: "rgb(60, 107, 42)",
    later: "rgb(92, 74, 156)",
  },
};
const inPlum = {
  paper: "rgb(248, 238, 246)",
  action: "rgb(138, 36, 120)",
  store: "rgb(185, 196, 247)",
  later: "rgb(255, 192, 143)",
};
const GOLD = "rgb(255, 215, 0)";

test("a palette recolors the drawing and prints what to pass", async ({ page }) => {
  await page.goto(GUIDE);
  await expect(palette(page, "Blue")).toBeChecked();
  expect(await paints(page)).toMatchObject(inBlue.light);
  await palette(page, "Plum").check();
  expect(await paints(page)).toMatchObject(inPlum);
  await expect(field(page, "store")).toHaveValue("#b9c4f7");
  await expect(printed(page)).toContainText("store: '#b9c4f7'");
  await expect(printed(page)).not.toContainText("#a9d68a");
  expect(await pastTheEdge(page)).toBe(0);
});

test("a color typed over Relay’s own is printed for both themes", async ({ page }) => {
  await page.goto(GUIDE);
  await palette(page, "Relay’s").check();
  await expect(printed(page)).toHaveText("const colors = {}");
  await field(page, "store").fill("gold");
  await expect(printed(page)).toHaveText(
    "const colors = {\n  light: {\n    store: 'gold',\n  },\n  dark: {\n    store: '#1d6b74',\n  },\n}",
  );
  expect((await paints(page)).store).toBe(GOLD);
  await expect(page.getByLabel("Pick a color for store")).toHaveValue("#ffd700");
  await expect(advice(page)).toBeEmpty();
});

test("the color picker changes the shades that go with a role too", async ({ page }) => {
  await page.goto(GUIDE);
  const before = await paints(page);
  await page.getByLabel("Pick a color for later").fill("#66ddcc");
  await expect.poll(async () => (await paints(page)).later).toBe("rgb(102, 221, 204)");
  const after = await paints(page);
  expect(after.withoutWaiting).not.toBe(before.withoutWaiting);
  expect({ ...after, later: "", withoutWaiting: "" }).toEqual({
    ...before,
    later: "",
    withoutWaiting: "",
  });
  await expect(field(page, "later")).toHaveValue("#66ddcc");
  await expect(printed(page)).toContainText("later: '#66ddcc'");
});

test("a color that is hard to read brings Relay’s warning, until it is changed", async ({
  page,
}) => {
  await page.goto(GUIDE);
  await field(page, "action").fill("#c77dff");
  await expect(advice(page)).toHaveText(
    /^In light mode, action #c77dff on paper #e9f1fb has \d\.\d:1 contrast\.Choose colors with at least 4\.5:1 contrast\.$/,
  );
  await expect(printed(page)).toContainText("action: '#c77dff'");
  await field(page, "action").fill("#5b1fa6");
  await expect(advice(page)).toBeEmpty();
  await field(page, "line").fill("#dddddd");
  await expect(advice(page)).toHaveText(/^In light mode, line .* at least 3:1 contrast\.$/);
  await palette(page, "Sand").check();
  await expect(advice(page)).toBeEmpty();
});

test("the theme on the page decides which colors change", async ({ page }) => {
  await page.goto(GUIDE);
  const light = page.getByText("You are changing the light theme’s colors.");
  const dark = page.getByText("You are changing the dark theme’s colors.");
  await expect(light).toBeVisible();
  await field(page, "store").fill("gold");
  await expect(printed(page)).toContainText("store: 'gold'");

  await themeButton(page).click();
  await expect(dark).toBeVisible();
  await expect(light).toBeHidden();
  await expect(field(page, "store")).toHaveValue("#3c6b2a");
  await expect.poll(() => paints(page)).toMatchObject(inBlue.dark);
  await field(page, "action").fill("#333333");
  await expect(advice(page)).toHaveText(/^In dark mode, action #333333 /);

  await themeButton(page).click();
  await expect(field(page, "store")).toHaveValue("gold");
  await expect(field(page, "action")).toHaveValue("#a63c06");
  await expect.poll(() => paints(page)).toMatchObject({ ...inBlue.light, store: GOLD });
  await expect(printed(page)).toHaveText(
    /light: \{[^}]*'#a63c06'[^}]*'gold'[^}]*\}.*dark: \{[^}]*'#333333'[^}]*'#3c6b2a'/s,
  );
});

for (const [what, value] of [
  ["half typed", "#12"],
  ["cleared", ""],
] as const)
  test(`a color that is ${what} leaves the last one on the drawing`, async ({ page }) => {
    await page.goto(GUIDE);
    await field(page, "store").fill("gold");
    await expect(printed(page)).toContainText("store: 'gold'");
    await field(page, "store").fill(value);
    await expect(advice(page)).toContainText(`Invalid color for light.store "${value}".`);
    await expect(advice(page)).toContainText("Use hex, RGB, HSL or a CSS color name.");
    await expect(field(page, "store")).toHaveAttribute("aria-invalid", "true");
    await expect(field(page, "store")).toHaveValue(value);
    expect((await paints(page)).store).toBe(GOLD);
    await expect(printed(page)).toContainText("store: 'gold'");

    await field(page, "store").fill("#ffd6a5");
    await expect(printed(page)).toContainText("store: '#ffd6a5'");
    await expect(advice(page)).toBeEmpty();
    await expect(field(page, "store")).toHaveAttribute("aria-invalid", "false");
  });

test("a color Relay refused is gone after a change of theme", async ({ page }) => {
  await page.goto(GUIDE);
  await field(page, "store").fill("#12");
  await expect(advice(page)).toContainText("Invalid color");
  await themeButton(page).click();
  await expect(advice(page)).toBeEmpty();
  await field(page, "later").fill("teal");
  await expect(printed(page)).toContainText("later: 'teal'");
  await themeButton(page).click();
  await expect(field(page, "store")).toHaveValue("#a9d68a");
});

test.describe("a change of theme before Relay has answered", { tag: "@desktop" }, () => {
  /** Holds the compiler until the returned function is called. */
  async function holdCompiler(page: Page) {
    const held = Promise.withResolvers<void>();
    await page.route(COMPILER, async (route) => {
      await held.promise;
      await route.continue();
    });
    return held.resolve;
  }

  test("takes back a color that Relay then refuses", async ({ page }) => {
    const release = await holdCompiler(page);
    await page.goto(GUIDE);
    await field(page, "store").fill("#12");
    await expect(advice(page)).toHaveText("Loading the compiler.");
    await themeButton(page).click();
    release();
    await expect(advice(page)).toBeEmpty();
    await field(page, "later").fill("teal");
    await expect(printed(page)).toContainText("later: 'teal'");
    await expect(advice(page)).toBeEmpty();
    await themeButton(page).click();
    await expect(field(page, "store")).toHaveValue("#a9d68a");
  });

  test("keeps a color that corrects a refused one", async ({ page }) => {
    await page.clock.install();
    await page.goto(GUIDE);
    await field(page, "store").fill("#12");
    await expect(advice(page)).toContainText("Invalid color");
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await field(page, "store").fill("gold");
    await themeButton(page).click();
    await page.clock.resume();
    await expect(printed(page)).toContainText("store: 'gold'");
    await themeButton(page).click();
    await expect(field(page, "store")).toHaveValue("gold");
  });
});

test("Reset brings the palette back", async ({ page }) => {
  await page.goto(GUIDE);
  await palette(page, "Plum").check();
  const before = await printed(page).textContent();
  await field(page, "store").fill("gold");
  await expect(printed(page)).toContainText("gold");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(printed(page)).toHaveText(before ?? "");
  await expect(field(page, "store")).toHaveValue("#b9c4f7");
  expect(await paints(page)).toMatchObject(inPlum);
});

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("Copy takes the whole object", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(GUIDE);
    const box = page.locator("[data-colors-demo]");
    await box.getByRole("button", { name: "Copy" }).click();
    await expect(box.getByRole("button", { name: "Copied" })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(await printed(page).textContent());
    expect(copied).toMatch(/^const colors = \{\n {2}light: \{\n {4}paper: '#e9f1fb',/);
  });

  test("a palette picked while the compiler loads wins over the color typed before", async ({
    page,
  }) => {
    let release = () => {};
    const released = new Promise<void>((done) => {
      release = done;
    });
    await page.route(COMPILER, async (route) => {
      await released;
      await route.continue();
    });
    const log: string[] = [];
    page.on("request", (request) => {
      if (COMPILER.test(request.url())) log.push("compiler");
    });
    await page.goto(GUIDE);
    await expect(palette(page, "Blue")).toBeVisible();
    await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
    log.push("typed");
    await field(page, "store").fill("gold");
    await expect(advice(page)).toHaveText("Loading the compiler.");
    await palette(page, "Plum").check();
    await expect(advice(page)).toBeEmpty();
    const seen = await printed(page).evaluateHandle((region) => {
      const texts: string[] = [];
      new MutationObserver(() => texts.push(region.textContent)).observe(region, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      return texts;
    });
    release();
    // The next answer comes after the one that was overtaken.
    await field(page, "later").fill("teal");
    await expect(printed(page)).toContainText("later: 'teal'");
    const texts = await seen.jsonValue();
    expect(texts).not.toHaveLength(0);
    expect(texts.filter((text) => text.includes("gold"))).toEqual([]);
    expect(await paints(page)).toMatchObject({ ...inPlum, later: "rgb(0, 128, 128)" });
    expect(log).toEqual(["typed", "compiler"]);
  });

  test("the controls arrive without moving anything", async ({ page }) => {
    let release = () => {};
    const released = new Promise<void>((done) => {
      release = done;
    });
    await page.route(/\/ColorsDemo\.astro[^/]*\.js$/, async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(GUIDE, { waitUntil: "commit" });
    await expect(drawing(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const next = page.getByRole("table").first();
    const top = () => next.evaluate((table) => table.getBoundingClientRect().top + scrollY);
    await expect(palette(page, "Blue")).toHaveCount(0);
    const before = await top();
    release();
    await expect(palette(page, "Blue")).toBeVisible();
    expect(await top()).toBe(before);
  });
});

for (const colorScheme of ["light", "dark"] as const)
  test(`the guide has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto(GUIDE);
    await field(page, "action").fill("#777777");
    await expect(advice(page)).toContainText("contrast");
    const { violations } = await new AxeBuilder({ page })
      .include("[data-colors-demo]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  for (const colorScheme of ["light", "dark"] as const)
    test(`the guide has the drawing and no controls in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(GUIDE);
      await expect(drawing(page)).toBeVisible();
      expect(await paints(page)).toMatchObject(inBlue[colorScheme]);
      await expect(page.locator("[data-colors-demo]").getByRole("radio")).toHaveCount(0);
      await expect(page.locator("[data-colors-demo]").getByRole("button")).toHaveCount(0);
      await expect(printed(page)).toBeHidden();
    });
});

// Chromium logs the blocked download as an error of its own.
unguarded(
  "without the compiler a typed color says so, and the palettes still work",
  { tag: "@desktop" },
  async ({ page }) => {
    const explained: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("the colors guide")) explained.push(message.text());
    });
    await page.route(COMPILER, (route) => route.abort());
    await page.goto(GUIDE);
    await field(page, "store").fill("gold");
    await expect(advice(page)).toContainText("The compiler didn’t load");
    expect(await paints(page)).toMatchObject(inBlue.light);
    await expect(printed(page)).not.toContainText("gold");
    expect(explained).toHaveLength(1);
    await palette(page, "Plum").check();
    await expect(advice(page)).toBeEmpty();
    expect(await paints(page)).toMatchObject(inPlum);
  },
);
