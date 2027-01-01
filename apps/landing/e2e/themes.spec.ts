/** The themes guide's drawing, which a reader puts in a theme and then makes their own. */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import { prepareDocument, type Theme } from "@steamfield/relay/publish";
import { examples } from "../src/themes/examples";
import { pastTheEdge } from "./support/measure";
import { holdFiles } from "./support/network";
import { expect, test } from "./support/test";

const GUIDE = "/docs/themes/";
/** The compiler and the code around it, which only a choice loads. */
const COMPILER = /\/_astro\/draw-example\.[^/]*\.js$/;

const demo = (page: Page) => page.locator("[data-themes-demo]");
const drawing = (page: Page) => demo(page).getByRole("img");
/** The box around the drawing on show, which scrolls when the drawing is wider. */
const map = (page: Page) => demo(page).locator("[data-themes-map]");
const printed = (page: Page) => page.getByRole("region", { name: "The theme option" });
const status = (page: Page) => demo(page).getByRole("status");
const reset = (page: Page) => demo(page).getByRole("button", { name: "Reset" });

/** One answer in a row. The theme's own answer has that in its name too. */
const answer = (page: Page, row: string, label: string) =>
  demo(page)
    .getByRole("group", { name: row, exact: true })
    .getByRole("radio", { name: new RegExp(`^${label}( \\(|$)`) });

/** Chooses an answer and waits until it is drawn. */
async function choose(page: Page, row: string, label: string, says: string | RegExp) {
  await answer(page, row, label).check();
  await expect(status(page)).toHaveText(says);
}

/** What a reader sees of the look: the drawing on screen, measured on a part, a link and a word. */
function looks(page: Page) {
  return drawing(page).evaluate((host) => {
    const svg = [...host.querySelectorAll("[data-themes-map] svg")].find(
      (one) => one.getClientRects().length > 0,
    );
    const css = (selector: string) => {
      const found = svg?.querySelector(selector);
      if (!found) throw new Error(`The drawing has no ${selector}.`);
      return getComputedStyle(found);
    };
    const number = (text: string) => Number.parseFloat(text) || 0;
    return {
      paper: getComputedStyle(host).backgroundColor,
      corner: number(css('[data-node="shop"] rect.face').rx),
      line: number(css('[data-node="shop"] rect.face').strokeWidth),
      link: number(css("[data-route] path").strokeWidth),
      font: css('[data-node="shop"] text').fontFamily.split(",")[0]?.replaceAll('"', ""),
    };
  });
}

/** Where every part of the drawing on screen starts, in whole pixels, and where the page goes on. */
function places(page: Page) {
  return drawing(page).evaluate((host) => {
    const top = (element: Element) => Math.round(element.getBoundingClientRect().top + scrollY);
    const parts = [...host.querySelectorAll<SVGGElement>("[data-themes-map] [data-node]")]
      .filter((part) => part.getClientRects().length > 0)
      .map((part) => [part.dataset.node, part.getAttribute("transform")]);
    const next = document.querySelector("[data-docs-article] h2");
    return { parts, next: next && top(next) };
  });
}

test("a theme changes the drawing in place and says what to pass", async ({ page }) => {
  await page.goto(GUIDE);
  await expect(answer(page, "Theme", "Press")).toBeChecked();
  await expect(printed(page)).toHaveText("theme: 'press',");
  const press = await looks(page);
  const before = await places(page);
  expect(before.parts.length).toBeGreaterThan(3);
  expect(press).toMatchObject({ corner: 0, font: "Relay Bitter" });

  await choose(page, "Theme", "Transit", "Redrawn in Transit.");
  await expect(printed(page)).toHaveText("theme: 'transit',");
  const transit = await looks(page);
  expect(transit.corner).toBeGreaterThan(4);
  expect(transit.link).toBeGreaterThan(press.link);
  expect(transit.font).toBe("system-ui");
  expect(await places(page)).toEqual(before);

  await choose(page, "Theme", "Switchboard", "Redrawn in Switchboard.");
  await expect(printed(page)).toHaveText("theme: 'switchboard',");
  const switchboard = await looks(page);
  expect(switchboard.line).toBeLessThan(press.line);
  expect(switchboard.link).toBeLessThan(press.link);
  expect(await places(page)).toEqual(before);
});

for (const [row, label, field, says, changed] of [
  ["Corners", "Soft", "corners: 'soft'", "Redrawn with soft corners.", "corner"],
  ["Lines", "Fine", "line: 'fine'", "Redrawn with fine lines.", "line"],
  ["Links", "Track", "links: 'track'", "Redrawn with track links.", "link"],
  ["Font", "Rubik", "font: 'rubik'", "Redrawn in the Rubik font.", "font"],
] as const)
  test(`${row} changes only that, and moves nothing`, async ({ page }) => {
    await page.goto(GUIDE);
    await expect(answer(page, row, label)).toBeVisible();
    const before = { looks: await looks(page), places: await places(page) };
    await choose(page, row, label, says);
    await expect(printed(page)).toHaveText(`theme: {\n  from: 'press',\n  ${field},\n},`);
    const after = await looks(page);
    expect(after[changed]).not.toBe(before.looks[changed]);
    expect({ ...after, [changed]: 0 }).toEqual({ ...before.looks, [changed]: 0 });
    expect(await places(page)).toEqual(before.places);
  });

test("the theme's own answers stay marked, and going back to one leaves only the name", async ({
  page,
}) => {
  await page.goto(GUIDE);
  const own = (row: string) =>
    demo(page)
      .getByRole("group", { name: row, exact: true })
      .getByRole("radio", { name: /\(the theme’s own\)$/ });
  await expect(own("Corners")).toHaveValue("square");
  await choose(page, "Corners", "Small", "Redrawn with small corners.");
  await expect(own("Corners")).toHaveValue("square");
  await expect(own("Corners")).not.toBeChecked();
  await choose(page, "Corners", "Square", "Redrawn with square corners.");
  await expect(printed(page)).toHaveText("theme: 'press',");

  await choose(page, "Theme", "Blocks", "Redrawn in Blocks.");
  for (const [row, value] of [
    ["Corners", "small"],
    ["Lines", "regular"],
    ["Links", "heavy"],
    ["Font", "rubik"],
  ] as const) {
    await expect(own(row)).toHaveCount(1);
    await expect(own(row)).toHaveValue(value);
    await expect(own(row)).toBeChecked();
  }
});

test("Reset puts the theme back and keeps the diagram", async ({ page }) => {
  await page.goto(GUIDE);
  const before = await looks(page);
  await choose(page, "Lines", "Fine", "Redrawn with fine lines.");
  await choose(page, "Font", "System", "Redrawn in the system’s font.");
  await reset(page).click();
  await expect(printed(page)).toHaveText("theme: 'press',");
  await expect(answer(page, "Lines", "Heavy")).toBeChecked();
  expect(await looks(page)).toEqual(before);

  await choose(page, "Diagram", "Pie", "Redrawn as a pie chart.");
  await reset(page).click();
  await expect(status(page)).toHaveText("Redrawn in Press.");
  await expect(answer(page, "Diagram", "Pie")).toBeChecked();
});

test("every kind of diagram fits, and the page under it stays where it is", async ({ page }) => {
  await page.goto(GUIDE);
  await expect(answer(page, "Diagram", "Flowchart")).toBeChecked();
  const { next } = await places(page);
  for (const [label, says, shows] of [
    ["Sequence", "Redrawn as a sequence.", /^Shop places an order/],
    ["State", "Redrawn as a state diagram.", /^A placed order/],
    ["Gantt", "Redrawn as a Gantt chart.", /^The plan for/],
    ["Pie", "Redrawn as a pie chart.", /^Where orders come from/],
    ["Data model", "Redrawn as a data model.", /^A customer has/],
    ["Flowchart", "Redrawn as a flowchart.", /^Shop sends an order/],
  ] as const) {
    await choose(page, "Diagram", label, says);
    await expect(drawing(page)).toHaveAccessibleName(shows);
    const [box, inner] = await Promise.all([
      drawing(page).boundingBox(),
      map(page).locator("svg:visible").boundingBox(),
    ]);
    if (!box || !inner) throw new Error(`The ${label} drawing isn't showing.`);
    expect(inner.y, label).toBeGreaterThanOrEqual(box.y);
    expect(inner.y + inner.height, label).toBeLessThanOrEqual(box.y + box.height);
    expect(await map(page).evaluate((box) => box.scrollWidth - box.clientWidth), label).toBe(0);
    expect((await places(page)).next, label).toBe(next);
  }
});

test("a choice that a diagram doesn't show says so", { tag: "@desktop" }, async ({ page }) => {
  await page.goto(GUIDE);
  await choose(page, "Diagram", "Pie", "Redrawn as a pie chart.");
  await answer(page, "Links", "Fine").check();
  await expect(status(page)).toHaveText(
    "That looks the same in a pie chart. Another diagram shows the difference.",
  );
  await expect(printed(page)).toContainText("links: 'fine'");
  await choose(page, "Diagram", "Flowchart", "Redrawn as a flowchart.");
  await expect(printed(page)).toContainText("links: 'fine'");
});

/** The option as a reader's own code would have it. */
const pasted = (text: string): Theme => new Function(`return { ${text} }.theme`)();

/** What Relay draws for a theme, as the browser would write it back. */
async function drawnByRelay(page: Page, source: string, theme: Theme) {
  const options = { instanceId: "themes-guide", mode: "auto", plain: true, width: 640 } as const;
  const markdown = `\`\`\`mermaid\n${source}\n\`\`\``;
  const result = await prepareDocument(markdown, { ...options, theme });
  const html = result.ok ? result.value.roots[0]?.html : undefined;
  if (!html) throw new Error("Relay drew nothing.");
  return page.evaluate((text) => {
    const holder = document.createElement("div");
    holder.innerHTML = text;
    const svgs = [...holder.querySelectorAll(".relay-map > svg")];
    const figure = holder.querySelector<HTMLElement>("figure");
    return { svgs: svgs.map((svg) => svg.outerHTML).join(""), style: figure?.style.cssText };
  }, html);
}

test.describe("what the page prints gives the same drawing in Relay", { tag: "@desktop" }, () => {
  const onPage = (page: Page) =>
    drawing(page).evaluate((host) => ({
      svgs: host.querySelector("[data-themes-map]")?.innerHTML,
      style: host.style.cssText,
    }));

  test("for a theme by its name", async ({ page }) => {
    await page.goto(GUIDE);
    await choose(page, "Theme", "Blueprint", "Redrawn in Blueprint.");
    const theme = pasted((await printed(page).textContent()) ?? "");
    expect(theme).toBe("blueprint");
    expect(await onPage(page)).toEqual(await drawnByRelay(page, examples.flowchart.source, theme));
  });

  test("for a changed theme, in another diagram", async ({ page }) => {
    await page.goto(GUIDE);
    await choose(page, "Diagram", "Data model", "Redrawn as a data model.");
    await choose(page, "Theme", "Transit", "Redrawn in Transit.");
    await choose(page, "Corners", "Square", "Redrawn with square corners.");
    await choose(page, "Links", "Fine", "Redrawn with fine links.");
    await choose(page, "Font", "Bitter", "Redrawn in the Bitter font.");
    const theme = pasted((await printed(page).textContent()) ?? "");
    expect(theme).toEqual({ from: "transit", corners: "square", links: "fine", font: "bitter" });
    expect(await onPage(page)).toEqual(await drawnByRelay(page, examples.er.source, theme));
  });
});

test("the page’s own button changes the drawing between light and dark", async ({ page }) => {
  await page.goto(GUIDE);
  await choose(page, "Theme", "Blueprint", "Redrawn in Blueprint.");
  expect((await looks(page)).paper).toBe("rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect.poll(async () => (await looks(page)).paper).toBe("rgb(11, 37, 80)");
  await expect(printed(page)).toHaveText("theme: 'blueprint',");
});

test.describe("on any screen", { tag: "@desktop" }, () => {
  test("the keyboard reaches every row and changes the drawing", async ({ page }) => {
    await page.goto(GUIDE);
    await answer(page, "Theme", "Press").focus();
    await page.keyboard.press("ArrowRight");
    await expect(status(page)).toHaveText("Redrawn in Blueprint.");
    await expect(answer(page, "Theme", "Blueprint")).toBeFocused();
    for (const [row, label] of [
      ["Diagram", "Flowchart"],
      ["Corners", "Square"],
      ["Lines", "Fine"],
      ["Links", "Fine"],
      ["Font", "System"],
    ] as const) {
      await page.keyboard.press("Tab");
      await expect(answer(page, row, label)).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(reset(page)).toBeFocused();
  });

  test("Copy takes the whole option", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(GUIDE);
    await choose(page, "Theme", "Blocks", "Redrawn in Blocks.");
    await demo(page).getByRole("button", { name: "Copy" }).click();
    await expect(demo(page).getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("theme: 'blocks',");
  });

  test("the compiler and a font load with the choice that needs them", async ({ page }) => {
    const log: string[] = [];
    page.on("request", (request) => {
      const file = /\/_astro\/(draw-example|bitter|rubik)\./.exec(request.url())?.[1];
      if (file) log.push(file);
    });
    await page.goto(GUIDE);
    await expect(answer(page, "Theme", "Press")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
    expect(log).toEqual(["bitter"]);
    await choose(page, "Theme", "Transit", "Redrawn in Transit.");
    expect(log).toEqual(["bitter", "draw-example"]);
    await choose(page, "Theme", "Blocks", "Redrawn in Blocks.");
    await expect.poll(() => log).toEqual(["bitter", "draw-example", "rubik"]);
  });

  test("the last of several quick choices is the only one drawn", async ({ page }) => {
    const compiler = await holdFiles(page, COMPILER);
    await page.goto(GUIDE);
    await answer(page, "Theme", "Blocks").check();
    await expect(status(page)).toHaveText("Loading the compiler.");
    await expect(printed(page)).toHaveText("theme: 'press',");
    const seen = await printed(page).evaluateHandle((region) => {
      const texts: string[] = [];
      new MutationObserver(() => texts.push(region.textContent)).observe(region, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      return texts;
    });
    await answer(page, "Theme", "Blueprint").check();
    await answer(page, "Theme", "Transit").check();
    compiler.release();
    await expect(status(page)).toHaveText("Redrawn in Transit.");
    // The next answer comes after any that was overtaken.
    await choose(page, "Diagram", "Pie", "Redrawn as a pie chart.");
    const texts = await seen.jsonValue();
    expect([...new Set(texts)]).toEqual(["theme: 'transit',"]);
    await expect(answer(page, "Theme", "Transit")).toBeChecked();
  });

  test("the controls arrive without moving anything", async ({ page }) => {
    const controls = await holdFiles(page, /\/ThemesDemo\.astro[^/]*\.js$/);
    await page.goto(GUIDE, { waitUntil: "commit" });
    await expect(drawing(page)).toBeVisible();
    // The drawing can show before the rest of the page has arrived, and `places` measures what is after it.
    await expect(page.locator("[data-docs-article] h2").first()).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    await expect(answer(page, "Theme", "Press")).toHaveCount(0);
    const before = await places(page);
    controls.release();
    await expect(answer(page, "Theme", "Press")).toBeVisible();
    expect(await places(page)).toEqual(before);
  });

  test("it works in a browser that keeps nothing", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage is off.", "SecurityError");
        },
      });
    });
    await page.goto(GUIDE);
    await choose(page, "Theme", "Transit", "Redrawn in Transit.");
    await expect(printed(page)).toHaveText("theme: 'transit',");
  });
});

test("no drawing is cut off at 390 px", { tag: "@desktop" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(GUIDE);
  // The widest two on a phone, and the one the page opens with.
  for (const [label, says] of [
    ["Gantt", "Redrawn as a Gantt chart."],
    ["Sequence", "Redrawn as a sequence."],
    ["Flowchart", "Redrawn as a flowchart."],
  ] as const) {
    await choose(page, "Diagram", label, says);
    expect(await map(page).evaluate((box) => box.scrollWidth - box.clientWidth), label).toBe(0);
  }
});

for (const width of [320, 390, 1280])
  test(`the drawing is the largest thing in the demo at ${width} px, and the page doesn't scroll sideways`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(GUIDE);
    await choose(page, "Theme", "Transit", "Redrawn in Transit.");
    expect(await pastTheEdge(page)).toBe(0);
    const area = async (selector: string) => {
      const box = await demo(page).locator(selector).boundingBox();
      return (box?.width ?? 0) * (box?.height ?? 0);
    };
    const shown = await area("[data-themes-drawing]");
    const rows = demo(page).getByRole("group");
    const heights = await rows.evaluateAll((all) =>
      all.map((row) => row.getBoundingClientRect().height),
    );
    const room = (await drawing(page).boundingBox())?.height ?? 0;
    expect(room).toBeGreaterThan(heights.reduce((sum, height) => sum + height, 0));
    expect(shown).toBeGreaterThan(await area("pre"));
  });

for (const colorScheme of ["light", "dark"] as const)
  test(`the guide has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto(GUIDE);
    await choose(page, "Theme", "Blueprint", "Redrawn in Blueprint.");
    const { violations } = await new AxeBuilder({ page })
      .include("[data-themes-demo]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  for (const [colorScheme, paper] of [
    ["light", "rgb(255, 255, 255)"],
    ["dark", "rgb(17, 17, 17)"],
  ] as const)
    test(`the guide has the drawing in Press and no controls in ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(GUIDE);
      await expect(drawing(page)).toBeVisible();
      expect(await looks(page)).toMatchObject({ paper, corner: 0, font: "Relay Bitter" });
      await expect(demo(page).getByRole("radio")).toHaveCount(0);
      await expect(demo(page).getByRole("button")).toHaveCount(0);
      await expect(printed(page)).toBeHidden();
    });
});

// Chromium logs the blocked download as an error of its own.
unguarded(
  "without the compiler the drawing and the controls stay as they were, and it says so",
  { tag: "@desktop" },
  async ({ page }) => {
    const explained: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("the themes guide")) explained.push(message.text());
    });
    await page.route(COMPILER, (route) => route.abort());
    await page.goto(GUIDE);
    const before = await looks(page);
    await answer(page, "Theme", "Transit").click();
    await expect(status(page)).toHaveText(
      "The compiler didn’t load, so the drawing stays as it was. Check your connection, then reload the page.",
    );
    expect(await looks(page)).toEqual(before);
    await expect(answer(page, "Theme", "Press")).toBeChecked();
    await expect(printed(page)).toHaveText("theme: 'press',");
    expect(explained).toHaveLength(1);
  },
);
