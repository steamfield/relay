/** The four places one file can be shown. */
import type { Locator, Page } from "@playwright/test";
import { caption, captions, DEMO_TIMEOUT, jumpTo, viewTitle } from "./support/diagram";
import { footerTop, heightSettles, roomBelow } from "./support/measure";
import { holdFiles } from "./support/network";
import { expect, test } from "./support/test";

const keeps = {
  docs: "Pick a theme and colors for the manual and its diagram. Play the steps or open Payments to see how a charge is retried.",
  editor:
    "Relay’s extension shows the diagram beside the file and redraws it as you type. The steps play there too. For now you build the extension from source.",
  github:
    "GitHub draws the file with Mermaid. It shows the parts, the links and the colors you set, but not Relay’s steps, states or color key.",
  svg: "A picture of one diagram at one step.",
};

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const place = (page: Page, name: string) => page.getByRole("tabpanel", { name, exact: true });
const mermaidDrawing = (page: Page) =>
  place(page, "GitHub").getByRole("img", { name: /^Shop leads to Orders\./ });
const paymentsDrawing = (page: Page) =>
  place(page, "GitHub").getByRole("img", { name: /^Orders leads to Charge\./ });
/** The last words of `checkout.md`, under its second diagram. */
const lastWords = (page: Page) =>
  place(page, "GitHub").getByText(
    "When the bank doesn’t answer, the charge waits in a queue and a worker tries it again.",
  );
const look = (page: Page, name: string) =>
  place(page, "Docs site")
    .getByRole("group", { name: "Theme", exact: true })
    .getByRole("radio", { name, exact: true });
const colors = (page: Page, name: "Blue" | "Sand" | "Plum" | "The theme’s own") =>
  place(page, "Docs site")
    .getByRole("group", { name: "Colors of the diagram" })
    .getByRole("radio", { name, exact: true });

/** The demo's first part: the pointer tries Press and returns to Switchboard in Blue. */
async function expectThemesPlayed(page: Page): Promise<void> {
  await expect(look(page, "Press")).toBeChecked({ timeout: 15_000 });
  await expect(colors(page, "Blue")).toBeChecked();
}

/** What a reader sees of the palette: the open view, its controls, and the site around it. */
function inks(docs: Locator): Promise<Record<string, string | undefined>> {
  return docs.evaluate((panel) => {
    const style = (selector: string) => {
      const shown = [...panel.querySelectorAll(selector)].find(
        (element) => element.getClientRects().length > 0,
      );
      return shown && getComputedStyle(shown);
    };
    return {
      part: style('.relay-map svg [data-fill="ink"]')?.fill,
      controls: style(".relay-stop")?.borderTopColor,
      sheet: style("[data-relay-root]")?.backgroundColor,
      site: style("[data-docs-site]")?.backgroundColor,
    };
  });
}
const NAVY = "rgb(20, 38, 77)";
const PALE_BLUE = "rgb(233, 241, 251)";
const NIGHT_BLUE = "rgb(16, 28, 58)";
const inSiteColors = {
  light: { part: NAVY, controls: "rgb(53, 71, 110)", sheet: PALE_BLUE, site: PALE_BLUE },
  dark: {
    part: "rgb(230, 238, 252)",
    controls: "rgb(159, 176, 212)",
    sheet: NIGHT_BLUE,
    site: NIGHT_BLUE,
  },
};
const inRelaysColors = {
  light: {
    part: "rgb(18, 24, 22)",
    controls: "rgb(54, 68, 62)",
    sheet: "rgb(255, 255, 255)",
    site: "rgb(255, 255, 255)",
  },
  dark: {
    part: "rgb(237, 243, 240)",
    controls: "rgb(169, 187, 178)",
    sheet: "rgb(20, 27, 25)",
    site: "rgb(20, 27, 25)",
  },
};
const inSand = {
  part: "rgb(58, 42, 28)",
  controls: "rgb(96, 74, 55)",
  sheet: "rgb(251, 243, 228)",
  site: "rgb(251, 243, 228)",
};
const still = (page: Page) => place(page, "SVG file").getByRole("img", { name: "Checkout" });

/** The named place is the only one on show, to the eye and to a screen reader. */
async function expectOnly(page: Page, name: string, line: string): Promise<void> {
  await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-hosts]").getByRole("tabpanel")).toHaveCount(1);
  await expect(place(page, name).getByText(line)).toBeVisible();
}

test("changes the manual’s theme, goes through the four places by itself, moving nothing below, and ends on the docs site", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.goto("/");
  await expect(caption(place(page, "Docs site"), captions.paid)).toBeAttached();
  await heightSettles(page);
  const before = await footerTop(page);
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  const docs = place(page, "Docs site");
  expect(await inks(docs)).toEqual(inSiteColors.light);
  await expect(look(page, "Press")).toBeChecked({ timeout: 15_000 });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Bitter/);
  await expect(colors(page, "The theme’s own")).toBeChecked();
  expect(Math.abs((await footerTop(page)) - before)).toBeLessThan(1);
  await page.clock.resume();
  await expect(colors(page, "Blue")).toBeChecked();
  await expect.poll(() => inks(docs)).toEqual(inSiteColors.light);
  for (const [name, line] of [
    ["VS Code", keeps.editor],
    ["GitHub", keeps.github],
    ["SVG file", keeps.svg],
    ["Docs site", keeps.docs],
  ] as const) {
    await expectOnly(page, name, line);
    expect(Math.abs((await footerTop(page)) - before), name).toBeLessThan(1);
  }
});

test("no place leaves a large empty area at its end while they change by themselves", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/");
  await expect(caption(place(page, "Docs site"), captions.paid)).toBeAttached();
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  await expectThemesPlayed(page);
  for (const [name, line, end] of [
    ["VS Code", keeps.editor, place(page, "VS Code").getByText("Read the walkthrough")],
    ["GitHub", keeps.github, lastWords(page)],
    ["SVG file", keeps.svg, place(page, "SVG file").getByText("checkout.svg")],
    ["Docs site", keeps.docs, place(page, "Docs site").getByText("Read the walkthrough")],
  ] as const) {
    await expectOnly(page, name, line);
    // The words can stand in a box of their own, whose padding counts too.
    expect(await roomBelow(end, place(page, name)), name).toBeLessThan(160);
  }
});

test("a place the reader chooses stays", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await tab(page, "GitHub").click();
  await expectOnly(page, "GitHub", keeps.github);
  await page.clock.runFor(10_000);
  await expectOnly(page, "GitHub", keeps.github);
});

test("a palette the reader picks stays, and so does the place", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  await colors(page, "Plum").check();
  await page.clock.runFor(10_000);
  await expect(colors(page, "Plum")).toBeChecked();
  await expectOnly(page, "Docs site", keeps.docs);
});

test("a drawing the demo asked for doesn’t replace the one the reader has started to use", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/");
  const docs = place(page, "Docs site");
  await expect(caption(docs, captions.paid)).toBeAttached();
  const late = await holdFiles(page, /checkout-press.*json$/);
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  const request = await late.requested;
  await docs.getByRole("button", { name: "Timeout", exact: true }).click();
  await expect(caption(docs, captions.timeout)).toBeVisible();
  late.release();
  await (await request.response())?.finished();
  await page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
  await expect(look(page, "Switchboard")).toBeChecked();
  await expect(caption(docs, captions.timeout)).toBeVisible();
  expect(await inks(docs)).toEqual(inSiteColors.light);
});

test("a docs site shows a diagram that opens", async ({ page }) => {
  await page.goto("/");
  await expectOnly(page, "Docs site", keeps.docs);
  const docs = place(page, "Docs site");
  await docs.getByRole("button", { name: "Explore Payments" }).first().click();
  await expect(viewTitle(docs)).toHaveText("Payments");
  await expect(caption(docs, captions.queued)).toBeVisible();
});

for (const theme of ["light", "dark"] as const)
  test(`the docs site’s diagram changes colors with its controls and an opened part in ${theme}`, async ({
    page,
  }, { project }) => {
    // The page's own theme button decides, whatever the system prefers.
    await page.emulateMedia({
      colorScheme: theme === "light" ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Dark theme" }).click();
    const docs = place(page, "Docs site");
    await expect.poll(() => inks(docs)).toEqual(inSiteColors[theme]);

    const relays = colors(page, "The theme’s own");
    await (project.name === "phone" ? relays.tap() : relays.click());
    await expect.poll(() => inks(docs)).toEqual(inRelaysColors[theme]);
    await docs.getByRole("button", { name: "Explore Payments" }).first().click();
    await expect(viewTitle(docs)).toHaveText("Payments");
    await expect.poll(() => inks(docs)).toEqual(inRelaysColors[theme]);

    await relays.press("ArrowRight");
    await expect(colors(page, "Blue")).toBeChecked();
    await expect.poll(() => inks(docs)).toEqual(inSiteColors[theme]);
    await expect(tab(page, "Docs site")).toHaveAttribute("aria-selected", "true");
  });

test.describe("the manual’s themes", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a new theme keeps the step inside Payments", async ({ page }) => {
    await page.goto("/");
    const docs = place(page, "Docs site");
    await docs.getByRole("button", { name: "Explore Payments" }).first().click();
    await docs.getByRole("button", { name: "Again", exact: true }).click();
    const again = caption(docs, "The retry worker charges the card again");
    await expect(again).toBeVisible();
    await look(page, "Blocks").check();
    await expect(docs.locator(".relay-map svg:visible text").first()).toHaveCSS(
      "font-family",
      /Relay Rubik/,
    );
    await expect(viewTitle(docs)).toHaveText("Payments");
    await expect(again).toBeVisible();
  });

  test("the manual uses the drawing’s font and outlines", async ({ page }) => {
    await page.goto("/");
    const docs = place(page, "Docs site");
    const title = docs.locator("p[data-surroundings]");
    const label = docs.locator("label").filter({ hasText: "Press" });
    await look(page, "Press").check();
    await expect(title).toHaveCSS("font-family", /Relay Bitter/);
    await expect(title).toHaveCSS("color", "rgb(13, 13, 13)");
    const border = () =>
      label.evaluate((el) => {
        const style = getComputedStyle(el);
        return [parseFloat(style.borderWidth), parseFloat(style.borderRadius)];
      });
    const [weight, corner] = await border();
    expect(weight).toBeGreaterThan(1.9);
    expect(weight).toBeLessThan(2.6);
    expect(corner).toBeLessThan(0.1);
    await look(page, "Transit").check();
    await expect(title).toHaveCSS("color", "rgb(22, 32, 58)");
    expect((await border())[1]).toBeCloseTo(8, 1);
  });

  test("a palette after Press recolors the site and the drawing but keeps the print", async ({
    page,
  }) => {
    await page.goto("/");
    const docs = place(page, "Docs site");
    const dots = docs.locator('.relay-map svg:visible [stroke-dasharray="0 4"]').first();
    await look(page, "Press").check();
    await expect(dots).toBeVisible();
    await colors(page, "Sand").check();
    await expect.poll(() => inks(docs)).toEqual(inSand);
    await expect(dots).toBeVisible();
    await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Bitter/);
  });

  test("the section keeps its height across all five themes", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await tab(page, "Docs site").click();
    const docs = place(page, "Docs site");
    await heightSettles(page);
    const height = () => docs.evaluate((el) => el.getBoundingClientRect().height);
    const before = await height();
    for (const [name, ink] of [
      ["Press", "rgb(13, 13, 13)"],
      ["Blueprint", "rgb(14, 42, 101)"],
      ["Transit", "rgb(22, 32, 58)"],
      ["Blocks", "rgb(28, 35, 51)"],
      ["Switchboard", "rgb(18, 24, 22)"],
    ] as const) {
      await look(page, name).check();
      await expect.poll(async () => (await inks(docs)).part).toBe(ink);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      expect(Math.abs((await height()) - before), name).toBeLessThan(1);
      const overflow = await docs
        .locator("[data-docs-site]")
        .evaluate((site) => site.scrollWidth - site.clientWidth);
      expect(overflow, name).toBeLessThan(1);
    }
  });

  test("a later choice wins while a drawing is on the way", { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.goto("/");
    const docs = place(page, "Docs site");
    // Load the print so the delayed drawing is the last thing Press needs.
    await look(page, "Press").check();
    await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Bitter/);
    await look(page, "Switchboard").check();
    await expect.poll(() => inks(docs)).toEqual(inRelaysColors.light);
    const late = await holdFiles(page, /checkout-press.*json$/);
    await look(page, "Press").check();
    const request = await late.requested;
    await look(page, "Blocks").check();
    await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Rubik/);
    late.release();
    await (await request.response())?.finished();
    await page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
    await expect(look(page, "Blocks")).toBeChecked();
    await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Rubik/);
  });

  test("an unreadable drawing leaves the last one usable", { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.route(/checkout-press.*json$/, (route) => route.fulfill({ body: "" }));
    await page.goto("/");
    const docs = place(page, "Docs site");
    await look(page, "Press").check();
    await expect(docs.getByText("Couldn’t load that drawing. Try again.")).toBeAttached();
    await expect(look(page, "Switchboard")).toBeChecked();
    await expect(colors(page, "Blue")).toBeChecked();
    await docs.getByRole("button", { name: "Timeout", exact: true }).click();
    await expect(caption(docs, captions.timeout)).toBeVisible();
    expect(await inks(docs)).toEqual(inSiteColors.light);
  });
});

test("VS Code shows the file beside a live preview", async ({ page }) => {
  await page.goto("/");
  await tab(page, "VS Code").click();
  await expectOnly(page, "VS Code", keeps.editor);
  const editor = place(page, "VS Code");
  await expect(editor.getByRole("region", { name: "The source of checkout.md" })).toContainText(
    'step timeout "The bank doesn’t answer, so the order waits"',
  );
  await editor.getByRole("button", { name: "Timeout", exact: true }).click();
  await expect(caption(editor, captions.timeout)).toBeVisible();
});

test("VS Code’s line leads to how to build the extension", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.goto("/");
  await tab(page, "VS Code").click();
  await place(page, "VS Code")
    .getByRole("link", { name: "For now you build the extension from source." })
    .click();
  await expect(page).toHaveURL(/\/docs\/vscode\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Preview in VS Code and Cursor");
});

test("GitHub shows the whole file, with Mermaid’s drawings of both diagrams", async ({ page }) => {
  await page.goto("/");
  await tab(page, "GitHub").click();
  await expectOnly(page, "GitHub", keeps.github);
  // Relay shows its current caption with an inline style, which a hidden place has to outrank.
  const section = page.getByRole("region", { name: "Where you can show a diagram" });
  await expect(caption(section, captions.paid)).toHaveCount(0);
  await expect(mermaidDrawing(page)).toBeVisible();
  // Mermaid shows the author's color too, without the key that says what it means.
  const colored = mermaidDrawing(page).locator(".card:visible");
  await expect(colored).toHaveText(["Payments", "Bank"]);
  await expect(mermaidDrawing(page).getByText("Handles card details")).toHaveCount(0);
  await expect(mermaidDrawing(page).locator(".nodeLabel:visible")).toHaveText([
    "Shop",
    "Orders",
    "Payments",
    "Bank",
    "Orders DB",
    "Receipts",
  ]);
  const words = "An order is saved first. Then Payments asks the bank to charge the card.";
  await expect(place(page, "GitHub").getByText(words)).toBeVisible();
  await expect(paymentsDrawing(page).locator(".nodeLabel:visible")).toHaveText([
    "Orders",
    "Charge",
    "Retries",
    "Worker",
    "Bank",
  ]);
  await expect(lastWords(page)).toBeVisible();
});

test("an SVG file shows the step where the order waits", async ({ page }) => {
  await page.goto("/");
  await tab(page, "SVG file").click();
  await expectOnly(page, "SVG file", keeps.svg);
  await expect(still(page)).toBeVisible();
  await expect(still(page).getByText("Retry in 1 min", { exact: true })).toBeVisible();
  await expect(still(page).getByText("Handles card details", { exact: true })).toBeVisible();
});

test("the SVG file changes with the theme button", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await tab(page, "SVG file").click();
  const name = still(page).getByText("Shop", { exact: true });
  await expect(name).toHaveCSS("fill", "rgb(18, 24, 22)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(name).toHaveCSS("fill", "rgb(237, 243, 240)");
});

test("a place the reader picks while it shows by itself leaves no empty room below", async ({
  page,
}) => {
  await page.goto("/");
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  await expectThemesPlayed(page);
  await expectOnly(page, "GitHub", keeps.github);
  await tab(page, "GitHub").click();
  await expect(lastWords(page)).toBeVisible();
  expect(await roomBelow(lastWords(page), place(page, "GitHub"))).toBeLessThan(120);
  await tab(page, "Docs site").click();
  await expect(caption(place(page, "Docs site"), captions.paid)).toBeVisible();
});

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("a diagram left playing waits for the reader to come back", async ({ page }) => {
    await page.goto("/");
    const docs = place(page, "Docs site");
    await docs.getByRole("button", { name: "Play from start" }).click();
    await expect(docs.getByRole("button", { name: "Pause" })).toBeVisible();
    await tab(page, "GitHub").click();
    await tab(page, "Docs site").click();
    await expect(docs.getByRole("button", { name: "Continue" })).toBeVisible();
  });

  test("changing the theme leaves a story playing", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
    await page.goto("/");
    await tab(page, "Docs site").click();
    await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
    const docs = place(page, "Docs site");
    await docs.getByRole("button", { name: "Play from start" }).click();
    await expect(caption(docs, captions.order)).toBeVisible();
    await look(page, "Press").check();
    await expect(docs.locator("p[data-surroundings]")).toHaveCSS("font-family", /Relay Bitter/);
    await colors(page, "Sand").check();
    await expect.poll(() => inks(docs)).toEqual(inSand);
    await expect(caption(docs, captions.order)).toBeVisible();
    await expect(docs.getByRole("button", { name: "Pause" })).toBeVisible();
    await page.clock.resume();
    await expect(caption(docs, captions.timeout)).toBeVisible({ timeout: DEMO_TIMEOUT });
    expect(await inks(docs)).toEqual(inSand);
  });

  test.describe("with reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("the arrow keys go through the places and around", async ({ page }) => {
      await page.goto("/");
      await tab(page, "Docs site").focus();
      for (const [name, line] of [
        ["VS Code", keeps.editor],
        ["GitHub", keeps.github],
        ["SVG file", keeps.svg],
        ["Docs site", keeps.docs],
      ] as const) {
        await page.keyboard.press("ArrowRight");
        await expect(tab(page, name)).toBeFocused();
        await expectOnly(page, name, line);
      }
      await page.keyboard.press("ArrowLeft");
      await expectOnly(page, "SVG file", keeps.svg);
    });
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  for (const theme of ["light", "dark"] as const)
    test(`the docs site’s diagram is in the site’s colors in ${theme}`, {
      tag: "@desktop",
    }, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      const docs = place(page, "Docs site");
      expect(await inks(docs)).toEqual({
        ...inSiteColors[theme],
        controls: undefined,
        // The site's own page shows through until Relay's script is running.
        sheet: "rgba(0, 0, 0, 0)",
      });
      await expect(docs.getByRole("radio")).toHaveCount(0);
    });

  test("GitHub’s drawings are the dark ones on a dark page", { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(mermaidDrawing(page).locator("svg#hosts-mermaid-dark")).toBeVisible();
    await expect(mermaidDrawing(page).locator("svg#hosts-mermaid-light")).toBeHidden();
    await expect(paymentsDrawing(page).locator("svg#hosts-payments-dark")).toBeVisible();
    await expect(paymentsDrawing(page).locator("svg#hosts-payments-light")).toBeHidden();
  });

  test("all four places follow each other, each with its drawing", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("tab")).toHaveCount(0);
    for (const [name, line] of [
      ["Docs site", keeps.docs],
      ["VS Code", keeps.editor],
      ["GitHub", keeps.github],
      ["SVG file", keeps.svg],
    ] as const) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(place(page, name).getByText(line)).toBeVisible();
    }
    for (const name of ["Docs site", "VS Code"])
      await expect(place(page, name).locator(".relay-map svg:visible")).toHaveCount(2);
    await expect(mermaidDrawing(page)).toBeVisible();
    await expect(still(page)).toBeVisible();
  });
});
