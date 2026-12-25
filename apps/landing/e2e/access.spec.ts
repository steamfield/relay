/** The page works without scripts and for people using assistive technology. */
import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, test as unguarded } from "@playwright/test";
import { caption, captions, hero, jumpTo, tour, viewTitle } from "./support/diagram";
import {
  answer,
  charge,
  choice,
  compare,
  expectComparison,
  expectLegend,
  expectPlainFlowchart,
  expectPlainSequence,
  expectStripe,
  openStripe,
  shop,
  start,
} from "./support/examples";
import { expect, test } from "./support/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const orderViews = [
  { part: "Order writer", id: "writer", labels: ["Placed", "Paid", "Delivered"] },
  {
    part: "Order store",
    id: "db",
    labels: ["Address", "Customer", "Order", "Order line", "Product", "Payment"],
  },
  {
    part: "Order API",
    id: "http",
    labels: ["OrderLine", "PaymentMethod", "Card", "BusinessCustomer", "Customer", "Order"],
  },
] as const;
type OrderView = (typeof orderViews)[number];

function shopFigure(page: Page, name: string) {
  return shop(page)
    .getByRole("figure")
    .filter({
      has: page.getByRole("region", { name, exact: true }),
    });
}

async function expectDrawing(page: Page, view: OrderView, theme: "light" | "dark") {
  const figure = shopFigure(page, view.part);
  const drawing = figure.locator(".relay-map > svg:visible");
  await expect(drawing).toBeVisible();
  // A class name can appear again as a method's return type.
  for (const text of view.labels)
    await expect(drawing.getByText(text, { exact: true }).first()).toBeVisible();
  const ink = theme === "dark" ? "rgb(237, 243, 240)" : "rgb(18, 24, 22)";
  await expect(drawing.getByText(view.labels[0], { exact: true })).toHaveCSS("fill", ink);
  if (view.id !== "writer") await expect(drawing.locator("[data-node]")).toHaveCount(6);
  return figure;
}

async function expectOrderStory(figure: Locator) {
  const steps = figure.getByRole("listitem").getByRole("strong");
  await expect(steps).toHaveCount(4);
  for (const step of await steps.all()) await expect(step).toBeVisible();
}

// Pressing a locator directly can focus a button that Tab would skip.
async function explore(page: Page, part: string) {
  const map = shop(page).getByRole("region", { name: "System diagram" });
  const button = map.getByRole("button", { name: `Explore ${part}`, exact: true });
  await expect(button).toBeVisible();
  await map.focus();
  const count = await map.getByRole("button").count();
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    if (await button.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(viewTitle(shop(page))).toHaveText(part);
  return button;
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(caption(tour(page), captions.paid)).toBeAttached();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

  test(`the new drawings have no accessibility violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await jumpTo(shop(page));
    await openStripe(page);
    await expectStripe(page);
    await expectLegend(page);
    for (const section of [start(page), compare(page)]) await choice(section, "Sequence").check();
    await expectPlainSequence(start(page));

    for (const name of ["Relay", "Mermaid"] as const) {
      await choice(compare(page), name).check();
      await expectComparison(compare(page), name);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(
        violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
        name,
      ).toEqual([]);
    }
  });

  test(`the keyboard opens each Orders view and returns to its part in ${colorScheme}`, async ({
    page,
    isMobile,
  }) => {
    if (isMobile) await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    const demo = shop(page);
    await jumpTo(demo);
    await explore(page, "Orders");
    const orders = demo.locator(".relay-map > svg:visible");
    await expect(orders.getByText("6 tables")).toBeVisible();
    await expect(orders.getByText("6 classes")).toBeVisible();
    for (const view of orderViews) {
      const button = await explore(page, view.part);
      await expect(demo.locator("[data-relay-path]")).toHaveAttribute(
        "data-relay-path",
        `shop.orders.${view.id}`,
      );
      const figure = await expectDrawing(page, view, colorScheme);
      if (view.id === "writer") {
        const playback = figure.getByRole("group", { name: "Playback" });
        await playback.getByRole("button", { name: "Place", exact: true }).press("Enter");
        await expect(playback.getByText("Now: Placed")).toBeVisible();
        await playback.getByRole("button", { name: "Pay", exact: true }).press("Enter");
        await expect(playback.getByText(/Step 2 of 4/)).toBeVisible();
        await expect(playback.getByText("Now: Paid")).toBeVisible();
      }
      await demo.getByRole("button", { name: "Back to Orders" }).press("Enter");
      await expect(viewTitle(demo)).toHaveText("Orders");
      await expect(button).toBeFocused();
    }
  });
}

// Chromium logs the blocked download as an error as well as the page's explanation.
unguarded(
  "a missing state player leaves the order readable and names the failed diagram",
  {
    tag: "@desktop",
  },
  async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const player = /\/_astro\/state[^/]*\.js$/;
    let blocked = false;
    await page.route(player, (route) => {
      blocked = true;
      return route.abort();
    });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await page.goto("/");
    await jumpTo(shop(page));
    await explore(page, "Orders");
    await explore(page, "Order writer");
    expect(blocked).toBe(true);
    const figure = await expectDrawing(page, orderViews[0], "light");
    await expectOrderStory(figure);
    expect(errors).toContainEqual(expect.stringMatching(/state diagram/i));
    expect(errors.join("\n")).not.toMatch(/sequence/i);
  },
);

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the text, the drawings and the story in words are all there", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const diagram of [hero(page), tour(page)]) {
      await expect(diagram.locator(".relay-map svg:visible")).toHaveCount(2);
      await expect(diagram.getByText(captions.timeout)).toBeVisible();
      await expect(diagram.getByText(captions.queued).first()).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Watch again" })).toBeHidden();
  });

  test("Stripe shows its drawing and both steps in words", async ({ page }) => {
    await page.goto("/");
    await expectStripe(page);
    const steps = shopFigure(page, "Stripe").getByRole("listitem").getByRole("strong");
    await expect(steps).toHaveText([charge, answer]);
    for (const step of await steps.all()) await expect(step).toBeVisible();
  });

  test("the winter plan in words links to the shop drawing", async ({ page }) => {
    await page.goto("/");
    const plan = page.locator("[data-scale-plan]");
    const words = plan.locator("figcaption");
    await expect(words).toBeVisible();
    await expect(words.locator("li li")).toHaveText([
      /^Retry failed charges,/,
      /^Move to a new card provider,/,
      /^Switch the old one off,/,
      /^Pay without an account,/,
      /^Follow a parcel,/,
    ]);
    for (const host of [shop(page), plan])
      await expect(host.locator("[data-relay-root]")).toHaveAttribute("data-relay-root", /^scale-/);
    await words.getByRole("link", { name: "Changes Orders and Stripe" }).click();
    const overview = shop(page).getByRole("figure").first().and(page.locator(":target"));
    await expect(overview.locator(".relay-map > svg:visible")).toBeInViewport();
    // Right under the header, which stays on screen.
    const header = page.getByRole("banner");
    const lower = await header.evaluate((el) => el.getBoundingClientRect().bottom);
    await expect
      .poll(() =>
        overview.evaluate((el, at) => Math.abs(el.getBoundingClientRect().top - at), lower),
      )
      .toBeLessThanOrEqual(1);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`Orders shows its story, tables and classes without scripts in ${colorScheme}`, async ({
      page,
      isMobile,
    }) => {
      if (isMobile) await page.setViewportSize({ width: 375, height: 812 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      for (const view of orderViews) {
        const figure = await expectDrawing(page, view, colorScheme);
        if (view.id === "writer") await expectOrderStory(figure);
      }
      for (const words of [
        /an order['’]s life/i,
        /what the shop remembers/i,
        /how the code fits together/i,
      ])
        await expect(
          page
            .getByRole("region", { name: "It works for large systems too" })
            .getByText(words)
            .first(),
        ).toBeVisible();
    });
  }

  test("both pasted examples, both sequence drawings and the color key are readable without switches", async ({
    page,
  }) => {
    await page.goto("/");
    await expectPlainFlowchart(start(page));
    await expectPlainSequence(start(page));
    await expectComparison(compare(page), "Mermaid");
    await expectComparison(compare(page), "Relay");
    for (const section of [start(page), compare(page)])
      await expect(section.getByRole("radio")).toHaveCount(0);
    await expectLegend(page);
    const editor = page.getByRole("region", { name: "The source of checkout.md" });
    await expect(editor).toContainText(/%%@legend .*"Handles card details"/);
  });
});
