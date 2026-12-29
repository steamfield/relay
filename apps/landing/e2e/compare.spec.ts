/** The checkout file drawn by Mermaid turns into Relay's drawing, and the switch shows either one. */
import type { Page } from "@playwright/test";
import { jumpTo } from "./support/diagram";
import { footerTop, heightSettles, roomBelow } from "./support/measure";
import { holdFiles } from "./support/network";
import { expect, test } from "./support/test";

type Drawing = "mermaid" | "relay";

const demo = (page: Page) => page.locator("[data-compare-demo]");
const choice = (page: Page, name: "Mermaid" | "Relay") =>
  demo(page).getByRole("radio", { name, exact: true });
const readable = {
  mermaid: (page: Page) => page.getByRole("img", { name: /^A flowchart of six plain boxes/ }),
  relay: (page: Page) => page.getByRole("img", { name: /^The same system after an order/ }),
};

async function expectOnly(page: Page, drawing: Drawing): Promise<void> {
  const other = drawing === "relay" ? "mermaid" : "relay";
  await expect(readable[other](page)).toHaveCount(0);
  await expect(readable[drawing](page)).toBeVisible();
  await expect(choice(page, drawing === "relay" ? "Relay" : "Mermaid")).toBeChecked();
}

/** Resolves once the parts are on their way, when both drawings can be seen. */
async function expectMoving(page: Page): Promise<void> {
  for (const drawing of ["mermaid", "relay"])
    await expect(page.locator(`[data-drawn-by=${drawing}]`)).toBeVisible();
}

/**
 * Moves a paused clock on until the parts have just set off. They stay on their way however slow the
 * machine is, because only this moves the clock.
 */
async function stepUntilMoving(page: Page): Promise<void> {
  const drawings = page.locator("[data-drawn-by]").filter({ visible: true });
  const step = async () => {
    await page.clock.runFor(100);
    return drawings.count();
  };
  await expect.poll(step, { intervals: [50], timeout: 15_000 }).toBe(2);
}

/** How far off a piece may be, in pixels. Nobody sees less, and it depends on the font and the rounding. */
const CLOSE = 3;

function expectInPlace(now: number[][], drawn: number[][]): void {
  expect(now).toHaveLength(drawn.length);
  const moved = now.filter((piece, index) =>
    piece.some((value, side) => Math.abs(value - (drawn[index]?.[side] ?? NaN)) > CLOSE),
  );
  expect(moved).toEqual([]);
}

/** Where a drawing's shapes and words are within the demo, in whole pixels. */
function places(page: Page, drawing: Drawing): Promise<number[][]> {
  return demo(page).evaluate((host, name) => {
    const origin = host.getBoundingClientRect();
    const pieces = host.querySelectorAll(
      `[data-drawn-by=${name}] :is(.label-container, .nodeLabel, [data-node] *)`,
    );
    // Relay's drawing for the other width is there too, without a box.
    const shown = [...pieces].filter((piece) => piece.getClientRects().length > 0);
    return shown.map((piece) => {
      const { x, y, width, height } = piece.getBoundingClientRect();
      return [x - origin.x, y - origin.y, width, height].map(Math.round);
    });
  }, drawing);
}

test("on a phone the full comparison drawing shows before scripts arrive and stays in place", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Wide drawings share a height.");
  const scripts = await holdFiles(page, "**/_astro/*.js");
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.readyState !== "loading");
  const drawing = readable.relay(page).locator("svg:visible");
  await page.evaluate(() => document.fonts.ready);
  expect(await drawing.isVisible()).toBe(true);
  const height = await drawing.evaluate((svg) => svg.getBoundingClientRect().height);
  scripts.release();
  await expectOnly(page, "relay");
  expect(await drawing.evaluate((svg) => svg.getBoundingClientRect().height)).toBe(height);
});

test("goes from Mermaid's drawing to Relay's by itself", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await expectOnly(page, "mermaid");
  await jumpTo(demo(page));
  await expectMoving(page);
  await expectOnly(page, "relay");
});

/** On a phone the reader starts the comparison. On desktop it plays once on its own. */
async function startComparison(page: Page, phone: boolean) {
  await page.goto("/");
  await expectOnly(page, phone ? "relay" : "mermaid");
  const relay = await places(page, "relay");
  if (phone) {
    await expect(
      page.locator("[data-tour]").getByRole("button", { name: "Watch again" }),
    ).toBeVisible();
    await choice(page, "Mermaid").check();
    await expectOnly(page, "mermaid");
  }
  const drawn = { mermaid: await places(page, "mermaid"), relay };
  await jumpTo(demo(page));
  if (phone) await choice(page, "Relay").check();
  await expectMoving(page);
  return drawn;
}

test("the switch turns the parts around while they move, and every part ends in its place", async ({
  page,
  isMobile,
}) => {
  const drawn = await startComparison(page, isMobile);

  await choice(page, "Mermaid").check();
  await expectOnly(page, "mermaid");
  expectInPlace(await places(page, "mermaid"), drawn.mermaid);

  await choice(page, "Relay").check();
  await expectMoving(page);
  await choice(page, "Mermaid").check();
  await choice(page, "Relay").check();
  await expectOnly(page, "relay");
  expectInPlace(await places(page, "relay"), drawn.relay);
});

test("both choices pressed before a frame is drawn still end on the last one", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.goto("/");
  await jumpTo(demo(page));
  await expectMoving(page);
  await expectOnly(page, "relay");
  await demo(page).evaluate((host) => {
    for (const name of ["mermaid", "relay"])
      host.querySelector<HTMLInputElement>(`[value=${name}]`)?.click();
  });
  await expectOnly(page, "relay");
  await expect(page.locator("[data-drawn-by=mermaid]")).toBeHidden();
});

test("a window resized during the movement carries on to the drawing for its new width", {
  tag: "@desktop",
}, async ({ page }) => {
  const phone = { width: 390, height: 844 };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(phone);
  await page.goto("/");
  await expectOnly(page, "relay");
  const drawn = await places(page, "relay");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.reload();
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await jumpTo(demo(page));
  await stepUntilMoving(page);
  await page.setViewportSize(phone);
  await expect.poll(() => places(page, "relay")).toHaveLength(drawn.length);
  await expect.poll(() => places(page, "relay")).not.toEqual(drawn);

  await page.clock.resume();
  // The sections above changed height too, which can leave the demo out of sight and waiting.
  await jumpTo(demo(page));
  await expectOnly(page, "relay");
  expectInPlace(await places(page, "relay"), drawn);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("starts on Relay's drawing, and the switch swaps at once", async ({ page }) => {
    await page.goto("/");
    await jumpTo(demo(page));
    await expectOnly(page, "relay");
    // Read in the same task as the press, before anything could move.
    const visible = await choice(page, "Mermaid").evaluate((input: HTMLInputElement) => {
      input.click();
      return [...document.querySelectorAll<HTMLElement>("[data-drawn-by]")]
        .filter((layer) => getComputedStyle(layer).visibility === "visible")
        .map((layer) => layer.dataset.drawnBy);
    });
    expect(visible).toEqual(["mermaid"]);
    await expectOnly(page, "mermaid");
  });
});

test("a sequence chosen while the parts move leaves them arrived, and moves nothing on a wide page", async ({
  page,
}, { project }) => {
  const { relay: drawn } = await startComparison(page, project.name === "phone");
  // Read in the same task as the press, before the parts could arrive by themselves.
  const stillMoving = await demo(page)
    .getByRole("radio", { name: "Sequence" })
    .evaluate((input: HTMLInputElement) => {
      input.click();
      return input.closest("[data-compare]")?.hasAttribute("data-moving");
    });
  expect(stillMoving).toBe(false);
  await expect(page.getByRole("img", { name: /^Relay’s drawing of the payment/ })).toBeVisible();
  await heightSettles(page);
  const before = await footerTop(page);

  await demo(page).getByRole("radio", { name: "Flowchart" }).check();
  await expectOnly(page, "relay");
  expectInPlace(await places(page, "relay"), drawn);
  // On a phone each example has its own height, so the shorter one leaves no gap.
  if (project.name === "desktop") expect(await footerTop(page)).toBe(before);
});

test("Mermaid’s drawing leaves no empty room below it on a narrow screen", async ({ page }, {
  project,
}) => {
  test.skip(project.name === "desktop", "On a wide page the drawings share their room.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await choice(page, "Mermaid").check();
  await expectOnly(page, "mermaid");
  expect(await roomBelow(readable.mermaid(page), demo(page))).toBeLessThan(60);
  await demo(page).getByRole("radio", { name: "Sequence" }).check();
  const payment = page.getByRole("img", { name: /^Mermaid’s drawing of the payment/ });
  expect(await roomBelow(payment, demo(page))).toBeLessThan(60);
  await choice(page, "Relay").check();
  await demo(page).getByRole("radio", { name: "Flowchart" }).check();
  await expectOnly(page, "relay");
});

test("a sequence chosen while Mermaid’s drawing shows by itself leaves no empty room", async ({
  page,
}, { project }) => {
  test.skip(project.name === "desktop", "On a wide page the drawings share their room.");
  await page.goto("/");
  await choice(page, "Mermaid").check();
  await expectOnly(page, "mermaid");
  await demo(page).getByRole("radio", { name: "Sequence" }).check();
  const payment = page.getByRole("img", { name: /^Mermaid’s drawing of the payment/ });
  expect(await roomBelow(payment, demo(page))).toBeLessThan(60);
});

test("Relay’s names in the sequence are all as tall as each other", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.goto("/");
  await demo(page).getByRole("radio", { name: "Sequence" }).check();
  await choice(page, "Relay").check();
  const drawing = page.getByRole("img", { name: /^Relay’s drawing of the payment/ });
  await expect(drawing).toBeVisible();
  const heights = await drawing
    .locator('svg[data-layout="wide"] [data-node] > rect.face')
    .evaluateAll((names) => names.map((name) => name.getAttribute("height")));
  expect(heights).toHaveLength(3);
  expect(new Set(heights).size).toBe(1);
});

test("the two switches have names of their own", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await expect(demo(page).getByRole("group", { name: "Example" }).getByRole("radio")).toHaveCount(
    2,
  );
  await expect(demo(page).getByRole("group", { name: "Drawn by" }).getByRole("radio")).toHaveCount(
    2,
  );
});

test.describe("the listing beside the drawings", () => {
  const section = (page: Page) => page.locator("[data-compare]");
  const example = (page: Page, name: "Flowchart" | "Sequence") =>
    demo(page).getByRole("radio", { name, exact: true });
  const showAll = (page: Page) => section(page).getByRole("button", { name: /^Show all/ });
  const showFewer = (page: Page) => section(page).getByRole("button", { name: "Show fewer lines" });
  const line = (page: Page, text: string) => section(page).getByText(text, { exact: true });
  const all = "Show all 33 lines";
  const first = [
    '%%@step charge "Payments asks the bank to charge the card"',
    "orders -.-> mail[Receipts]",
  ] as const;
  const rest = [
    '%%@step timeout "The bank doesn’t answer, so the order waits"',
    '%%@state mail done "Sent"',
  ] as const;
  /** The sequence's is shorter than its drawing, so all of it shows. */
  const sequence = ["stripe->>bank: Charge $42", "bank-->>stripe: Declined"];

  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

  test("the flowchart’s shows its first steps, and a button opens the rest and folds it", async ({
    page,
  }) => {
    await page.goto("/");
    const button = section(page).getByRole("button", { name: all, exact: true });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    for (const text of first) await expect(line(page, text)).toBeVisible();
    for (const text of rest) await expect(line(page, text)).toBeHidden();
    await button.scrollIntoViewIfNeeded();
    const firstLine = await line(page, first[0]).boundingBox();

    await button.press("Enter");
    await expect(showFewer(page)).toBeFocused();
    await expect(showFewer(page)).toHaveAttribute("aria-expanded", "true");
    for (const text of [...first, ...rest]) await expect(line(page, text)).toBeVisible();
    expect(await line(page, first[0]).boundingBox()).toEqual(firstLine);

    await showFewer(page).press("Enter");
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport();
    for (const text of rest) await expect(line(page, text)).toBeHidden();
  });

  test("ends beside the drawing, which stays in sight below the header while the open lines scroll", {
    tag: "@desktop",
  }, async ({ page }) => {
    // The narrowest page with the two beside each other, where the most lines wrap.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    expect(await roomBelow(showAll(page), demo(page))).toBeGreaterThanOrEqual(0);
    expect(await roomBelow(showAll(page), demo(page))).toBeLessThan(160);
    await showAll(page).click();
    await jumpTo(line(page, "orders ==> payments[Payments]"));
    const top = (await demo(page).boundingBox())?.y;
    expect(top).toBeGreaterThanOrEqual(64);
    expect(top).toBeLessThan(120);
  });

  test("stays open when the other tool draws, and folds when its example is put away", async ({
    page,
  }) => {
    await page.goto("/");
    await example(page, "Sequence").check();
    await heightSettles(page);
    const folded = await footerTop(page);
    await example(page, "Flowchart").check();

    await showAll(page).click();
    await choice(page, "Mermaid").check();
    await choice(page, "Relay").check();
    await expect(line(page, rest[0])).toBeVisible();

    await example(page, "Sequence").check();
    for (const text of sequence) await expect(line(page, text)).toBeVisible();
    await expect(showAll(page)).toBeHidden();
    await heightSettles(page);
    expect(await footerTop(page)).toBe(folded);

    await example(page, "Flowchart").check();
    await expect(section(page).getByRole("button", { name: all })).toBeVisible();
    await expect(line(page, rest[0])).toBeHidden();
  });

  test("stays open through a wider window and another theme", { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await showAll(page).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(showFewer(page)).toBeVisible();
    await expect(line(page, rest[1])).toBeVisible();
  });

  test.describe("without scripts", () => {
    test.use({ javaScriptEnabled: false });

    test("shows every line of both files and no button", async ({ page }) => {
      await page.goto("/");
      for (const text of [...first, ...rest, ...sequence])
        await expect(line(page, text)).toBeVisible();
      await expect(section(page).getByRole("button")).toHaveCount(0);
    });
  });
});
