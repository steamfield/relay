/** The checkout file drawn by Mermaid turns into Relay's drawing, and the switch shows either one. */
import type { Page } from "@playwright/test";
import { jumpTo } from "./support/diagram";
import { footerTop, heightSettles, roomBelow } from "./support/measure";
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

test("goes from Mermaid's drawing to Relay's by itself", async ({ page }) => {
  await page.goto("/");
  await expectOnly(page, "mermaid");
  await jumpTo(demo(page));
  await expectMoving(page);
  await expectOnly(page, "relay");
});

test("the switch turns the parts around while they move, and every part ends in its place", async ({
  page,
}) => {
  await page.goto("/");
  await expectOnly(page, "mermaid");
  const drawn = { mermaid: await places(page, "mermaid"), relay: await places(page, "relay") };
  await jumpTo(demo(page));
  await expectMoving(page);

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
  await page.clock.install();
  await page.reload();
  await jumpTo(demo(page));
  await expectMoving(page);
  // Stops the clock just after the parts set off, so they are still on their way after the resize.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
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
  await page.goto("/");
  await expectOnly(page, "mermaid");
  const drawn = await places(page, "relay");
  await jumpTo(demo(page));
  await expectMoving(page);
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
  await expectOnly(page, "mermaid");
  await demo(page).getByRole("radio", { name: "Sequence" }).check();
  const payment = page.getByRole("img", { name: /^Mermaid’s drawing of the payment/ });
  expect(await roomBelow(payment, demo(page))).toBeLessThan(60);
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
