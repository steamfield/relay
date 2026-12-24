/** The large system prints in, shows what a part connects to, opens two levels deep, and fits each view. */
// The browser logs a blocked download as an error, which the shared `test` would refuse.
import { type Locator, type Page, test as unguarded } from "@playwright/test";
import { jumpTo, viewTitle } from "./support/diagram";
import { footerTop, heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

const scale = (page: Page) => page.locator("[data-scale-diagram]");
const drawing = (page: Page) => scale(page).locator(".relay-map > svg:visible");
const part = (page: Page, id: string) => drawing(page).locator(`[data-node="${id}"]`);
const openPart = (page: Page, name: string) =>
  scale(page).getByRole("button", { name: `Explore ${name}` });

/** The parts and links drawn at full strength, in alphabetical order. */
function standingOut(page: Page): Promise<{ parts: string[]; links: string[] }> {
  return drawing(page).evaluate((svg) => {
    const strong = (element: Element) => getComputedStyle(element).opacity === "1";
    const names = (kind: "node" | "route") =>
      [...svg.querySelectorAll<SVGGElement>(`[data-${kind}]`)]
        .filter(strong)
        .map((element) => element.dataset[kind] ?? "")
        .sort();
    return { parts: names("node"), links: names("route") };
  });
}

/** How many of the drawing's parts and links stand out. */
async function strongCount(page: Page): Promise<number[]> {
  const { parts, links } = await standingOut(page);
  return [parts.length, links.length];
}

/** Scrolls to a screen above the diagram, near enough for its code to load but not to print. */
async function comeNear(page: Page): Promise<void> {
  await scale(page).evaluate((host) =>
    scrollTo({
      top: host.getBoundingClientRect().top + scrollY - innerHeight * 1.5,
      behavior: "instant",
    }),
  );
  await expect(openPart(page, "Orders")).toBeAttached();
}

/** Everything the print-in moves that hasn't reached its final look. */
function unfinished(svg: Locator): Promise<number> {
  return svg.evaluate((drawn) => {
    const partial = [drawn, ...drawn.querySelectorAll("*")].filter((element) => {
      const { opacity, strokeDasharray } = getComputedStyle(element);
      return (
        opacity !== "1" || (strokeDasharray !== "none" && !element.hasAttribute("stroke-dasharray"))
      );
    });
    return partial.length;
  });
}

/** How tall the diagram is, where it starts on screen, and the space from its drawing to the next section. */
async function room(page: Page): Promise<{ height: number; top: number; gap: number }> {
  const box = await scale(page).evaluate((host) => {
    const { height, top } = host.getBoundingClientRect();
    return { height, top };
  });
  const bottom = await drawing(page).evaluate((svg) => svg.getBoundingClientRect().bottom);
  const next = await page
    .getByRole("heading", { name: "Write it yourself, or ask an agent" })
    .evaluate((heading) => heading.getBoundingClientRect().top);
  return { ...box, gap: next - bottom };
}

/** Presses a part's control where it is, and returns the diagram's height before anything has moved. */
function pressAndMeasure(page: Page, name: string): Promise<number> {
  return openPart(page, name).evaluate((control: HTMLElement) => {
    const host = control.closest("[data-scale-diagram]");
    control.click();
    return host?.getBoundingClientRect().height ?? 0;
  });
}

/** Every part and link of the overview. */
const WHOLE = [10, 10];
const AROUND_ORDERS = {
  parts: ["edge", "events", "orders", "stripe"],
  links: ["edge>orders", "orders>events", "orders>stripe"],
};

test("prints in when it is seen and ends complete, moving nothing below it", async ({ page }) => {
  await page.goto("/");
  await comeNear(page);
  await heightSettles(page);
  const before = await footerTop(page);
  expect(await unfinished(drawing(page))).toBeGreaterThan(0);

  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  await expect(part(page, "reporting")).toContainText("Reporting");
  expect(await footerTop(page)).toBe(before);
});

test.describe("on a small phone", () => {
  // Here the diagram reaches half the screen only once its entrance has lifted it.
  test.use({ viewport: { width: 375, height: 812 } });

  test("prints in when a link leads straight to its section", async ({ page }) => {
    await page.goto("/#scale-title");
    await expect(drawing(page)).toBeAttached();
    await expect.poll(() => unfinished(drawing(page))).toBe(0);
  });

  /** Leaves only the end of the diagram on screen, this many pixels of it. */
  const showEnd = (page: Page, pixels: number) =>
    scale(page).evaluate((host, visible) => {
      const { bottom } = host.getBoundingClientRect();
      scrollTo({ top: bottom + scrollY - visible, behavior: "instant" });
    }, pixels);

  for (const [what, act] of [
    ["the last pixels it needs scroll in", (page: Page) => showEnd(page, 406)],
    [
      "the window gets short enough",
      (page: Page) => page.setViewportSize({ width: 375, height: 800 }),
    ],
  ] as const)
    test(`prints in when ${what}`, async ({ page }) => {
      await page.goto("/");
      await comeNear(page);
      await heightSettles(page);
      await showEnd(page, 403);
      await page.waitForTimeout(1500);
      expect(await unfinished(drawing(page))).toBeGreaterThan(0);
      await act(page);
      await expect.poll(() => unfinished(drawing(page))).toBe(0);
    });
});

test("a short view eases to its own height without moving the diagram, and Back restores it", async ({
  page,
}) => {
  await page.goto("/");
  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  const overview = await room(page);

  expect(await pressAndMeasure(page, "Front door")).toBeCloseTo(overview.height, 0);
  await expect(viewTitle(scale(page))).toHaveText("Front door");
  await heightSettles(page);
  const short = await room(page);
  expect(short.height).toBeLessThan(overview.height - 100);
  expect(short.gap).toBeCloseTo(overview.gap, 0);
  expect(short.top).toBeCloseTo(overview.top, 0);

  await scale(page).getByRole("button", { name: "Back to Online shop" }).click();
  await expect(viewTitle(scale(page))).toHaveText("Online shop");
  await heightSettles(page);
  const { height, gap } = await room(page);
  expect(height).toBeCloseTo(overview.height, 0);
  expect(gap).toBeCloseTo(overview.gap, 0);
});

test("Back pressed while a view opens carries on from the height on screen", async ({ page }) => {
  await page.goto("/");
  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  const overview = (await room(page)).height;
  await openPart(page, "Front door").click();

  // Presses in the first frame that is well on its way, so a slow machine can't miss it.
  const { before, after } = await scale(page).evaluate(async (host, enough) => {
    const height = () => host.getBoundingClientRect().height;
    // A real press arrives between frames, once the last one is on screen.
    const nextFrame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    while (height() > enough) await nextFrame();
    const before = height();
    host.querySelector<HTMLElement>('button[aria-label="Back to Online shop"]')?.click();
    return { before, after: height() };
  }, overview - 60);
  expect(after).toBeCloseTo(before, 0);
  await heightSettles(page);
  expect((await room(page)).height).toBeCloseTo(overview, 0);
});

test("an open view fits its new height after the window gets narrower", {
  tag: "@desktop",
}, async ({ page }) => {
  const narrow = { width: 600, height: 900 };
  await page.setViewportSize(narrow);
  await page.goto("/");
  await comeNear(page);
  await heightSettles(page);
  const { gap } = await room(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  await openPart(page, "Front door").click();
  await expect(viewTitle(scale(page))).toHaveText("Front door");
  await heightSettles(page);
  const wide = await room(page);

  await page.setViewportSize(narrow);
  await heightSettles(page);
  const turned = await room(page);
  expect(turned.height).toBeGreaterThan(wide.height + 100);
  expect(turned.gap).toBeCloseTo(gap, 0);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a short view has its own height at once", async ({ page }) => {
    await page.goto("/");
    await comeNear(page);
    const overview = await room(page);
    const pressed = await pressAndMeasure(page, "Front door");
    expect(pressed).toBeLessThan(overview.height - 100);
    await heightSettles(page);
    const short = await room(page);
    expect(short.height).toBeCloseTo(pressed, 0);
    expect(short.gap).toBeCloseTo(overview.gap, 0);
  });

  test("pointing at Orders lights its links and neighbors, and leaving clears them", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto("/");
    await comeNear(page);
    await openPart(page, "Orders").hover();
    await expect.poll(() => standingOut(page)).toEqual(AROUND_ORDERS);
    const link = drawing(page).locator('[data-route="orders>stripe"] path');
    await expect(link).toHaveCSS("stroke", "rgb(34, 84, 181)");
    await page.getByRole("heading", { name: "It works for large systems too" }).hover();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });

  test("focusing a part's control lights it too, and moving on clears it", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto("/");
    await comeNear(page);
    await scale(page).getByRole("region", { name: "System diagram" }).focus();
    await page.keyboard.press("Tab");
    await expect(openPart(page, "Website")).toBeFocused();
    await expect
      .poll(() => standingOut(page))
      .toEqual({ parts: ["edge", "web"], links: ["web>edge"] });
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });
});

test.describe("on a small touch screen", { tag: "@desktop" }, () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    contextOptions: { reducedMotion: "reduce" },
  });

  test("a tap lights a part, and a tap elsewhere clears it", async ({ page }) => {
    await page.goto("/");
    await comeNear(page);
    await part(page, "events").tap();
    await expect
      .poll(() => standingOut(page))
      .toEqual({
        parts: ["background", "catalog", "events", "orders", "reporting"],
        links: ["catalog>events", "events>background", "events>reporting", "orders>events"],
      });
    await page.getByRole("heading", { name: "It works for large systems too" }).tap();
    await expect.poll(() => strongCount(page)).toEqual(WHOLE);
  });
});

test("Background work opens, then Fulfilment, and Back returns twice with nothing left lit", async ({
  page,
}) => {
  await page.goto("/");
  await jumpTo(scale(page));
  await openPart(page, "Background work").click();
  await expect(viewTitle(scale(page))).toHaveText("Background work");
  await expect(viewTitle(scale(page))).toBeInViewport();
  await expect.poll(() => strongCount(page)).toEqual([9, 10]);
  await openPart(page, "Fulfilment").click();
  await expect(viewTitle(scale(page))).toHaveText("Fulfilment");
  await expect.poll(() => strongCount(page)).toEqual([8, 7]);

  // By keyboard, Back lands on the control of the part it left, which must not light by itself.
  await scale(page).getByRole("button", { name: "Back to Background work" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Background work");
  await scale(page).getByRole("button", { name: "Back to Online shop" }).press("Enter");
  await expect(viewTitle(scale(page))).toHaveText("Online shop");
  // The camera outlasts the highlight's fade, so nothing can still be on its way.
  await expect(scale(page).locator(".relay-camera")).toHaveCount(0);
  await expect.poll(() => strongCount(page)).toEqual(WHOLE);
});

test("the controls stay put while Stripe plays", async ({ page }) => {
  await page.goto("/");
  await jumpTo(scale(page));
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  await openPart(page, "Stripe").click();
  await expect(viewTitle(scale(page))).toHaveText("Stripe");
  await expect(scale(page).locator(".relay-camera")).toHaveCount(0);
  const slider = scale(page).getByRole("button", { name: "Answer", exact: true });
  const top = () =>
    slider.evaluate((step) => {
      const host = step.closest("[data-scale-diagram]");
      return Math.round(
        step.getBoundingClientRect().top - (host?.getBoundingClientRect().top ?? 0),
      );
    });
  const before = await top();
  await scale(page).getByRole("button", { name: "Play from start" }).click();
  await expect(scale(page).getByText("Playing · Step 2 of 2")).toBeVisible();
  expect(await top()).toBe(before);
  await expect(scale(page).getByText("Complete · Step 2 of 2")).toBeVisible({ timeout: 15_000 });
  expect(await top()).toBe(before);
  // The approved payment is the one that plays. The declined one stays in the drawing. On a phone the
  // legend is a drawing of its own.
  await expect(drawing(page).filter({ hasText: "Declined · not this time" })).toBeVisible();
});

test("the controls stay put whichever step of the order's life is showing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await comeNear(page);
  await openPart(page, "Orders").click();
  await openPart(page, "Order writer").click();
  const tops: number[] = [];
  for (const name of ["Place", "Pay", "Pack", "Deliver"]) {
    const step = scale(page).getByRole("button", { name, exact: true });
    await step.press("Enter");
    await expect(step).toHaveAttribute("aria-current", "step");
    const title = scale(page).getByRole("group", { name: "Playback" }).getByRole("heading");
    tops.push(
      await title.evaluate((heading) =>
        Math.round(
          heading.getBoundingClientRect().top -
            (heading.closest("[data-scale-diagram]")?.getBoundingClientRect().top ?? 0),
        ),
      ),
    );
  }
  expect(new Set(tops).size).toBe(1);
});

test("pointing at a participant of the sequence fades nothing", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await comeNear(page);
  await openPart(page, "Stripe").click();
  await drawing(page).locator('[data-node="bank"]').hover();
  await expect(scale(page).locator("[data-quiet]")).toHaveCount(0);
});

unguarded(
  "without the code that plays it, Stripe still opens to its drawing and its steps in words",
  {
    tag: "@desktop",
  },
  async ({ page }) => {
    await page.route(/\/_astro\/sequence[^/]*\.js$/, (route) => route.abort());
    await page.goto("/");
    await comeNear(page);
    await openPart(page, "Stripe").click();
    await expect(viewTitle(scale(page))).toHaveText("Stripe");
    await expect(drawing(page)).toContainText("Charge $42");
    await expect(
      scale(page).getByText("The bank approves, and checkout can finish", { exact: true }),
    ).toBeVisible();
  },
);

test("the shop prints while the plan's code is still on its way", { tag: "@desktop" }, async ({
  page,
}) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.route(/\/_astro\/gantt[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest(/\/_astro\/gantt[^/]*\.js$/);
  await page.goto("/");
  await jumpTo(scale(page));
  await asked;
  await expect.poll(() => unfinished(drawing(page))).toBe(0);
  const rows = page.locator("[data-scale-plan] .relay-row");
  await expect(rows).toHaveCount(0);
  arrive();
  await expect(rows).toHaveCount(4);
});

unguarded(
  "when Relay refuses the shop, a task's link still leads to its drawing",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const index = document.querySelector("[data-scale-diagram] [data-relay-index]");
        if (index) index.textContent = "{}";
      });
    });
    const refused = page.waitForEvent("console", (message) =>
      message.text().startsWith("The diagram in the large system stayed static."),
    );
    await page.goto("/");
    await jumpTo(scale(page));
    await refused;
    const plan = page.locator("[data-scale-plan]");
    await plan.locator('svg:visible a[data-task="provider"]').click();
    const overview = scale(page).locator("figure:target");
    await expect(overview.locator(".relay-map > svg:visible")).toBeInViewport();
    // The plan in words is hidden from view here, and a screen reader still gets its links.
    await expect(plan.getByRole("link", { name: "Changes Checkout in Website" })).toHaveCount(1);
  },
);
