/** The four places one file can be shown, and the way to the playground that ends the page. */
import type { Page } from "@playwright/test";
import { caption, captions, jumpTo, viewTitle } from "./support/diagram";
import { heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

const keeps = {
  docs: "Keeps everything. The steps play, and Payments opens to show what is inside it.",
  editor:
    "Keeps everything, beside the file. With Relay’s extension the drawing follows your edits.",
  github: "Keeps the parts and links, drawn by Mermaid. The steps, states and colors don’t show.",
  svg: "Keeps one diagram at one step, as a picture. It needs no scripts.",
};

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const place = (page: Page, name: string) => page.getByRole("tabpanel", { name, exact: true });
const mermaidDrawing = (page: Page) =>
  place(page, "GitHub").getByRole("img", { name: /^Shop leads to Orders\./ });
const still = (page: Page) => place(page, "SVG file").getByRole("img", { name: "Checkout" });

/** The named place is the only one on show, to the eye and to a screen reader. */
async function expectOnly(page: Page, name: string, line: string): Promise<void> {
  await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  await expect(place(page, name).getByText(line)).toBeVisible();
}

test("goes through the four places by itself and ends on the docs site", async ({ page }) => {
  await page.goto("/");
  await jumpTo(page.getByRole("tablist", { name: "Places" }));
  await expectOnly(page, "VS Code", keeps.editor);
  await expectOnly(page, "GitHub", keeps.github);
  await expectOnly(page, "SVG file", keeps.svg);
  await expectOnly(page, "Docs site", keeps.docs);
  await expect(page.locator("[data-hosts]")).toHaveAttribute("data-demo", "done");
});

test("a place the reader chooses stays", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await tab(page, "GitHub").click();
  await expectOnly(page, "GitHub", keeps.github);
  await page.clock.runFor(10_000);
  await expectOnly(page, "GitHub", keeps.github);
});

test("a docs site shows a diagram that opens", async ({ page }) => {
  await page.goto("/");
  await expectOnly(page, "Docs site", keeps.docs);
  const docs = place(page, "Docs site");
  await docs.getByRole("button", { name: "Explore Payments" }).first().click();
  await expect(viewTitle(docs)).toHaveText("Payments");
  await expect(caption(docs, captions.queued)).toBeVisible();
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

test("GitHub shows Mermaid’s drawing", async ({ page }) => {
  await page.goto("/");
  await tab(page, "GitHub").click();
  await expectOnly(page, "GitHub", keeps.github);
  // Relay shows its current caption with an inline style, which a hidden place has to outrank.
  const section = page.getByRole("region", { name: "Where it works" });
  await expect(caption(section, captions.paid)).toHaveCount(0);
  await expect(mermaidDrawing(page)).toBeVisible();
  await expect(mermaidDrawing(page).locator(".nodeLabel:visible")).toHaveText([
    "Shop",
    "Orders",
    "Payments",
    "Bank",
    "Orders DB",
    "Receipts",
  ]);
});

test("an SVG file shows the step where the order waits", async ({ page }) => {
  await page.goto("/");
  await tab(page, "SVG file").click();
  await expectOnly(page, "SVG file", keeps.svg);
  await expect(still(page)).toBeVisible();
  await expect(still(page).getByText("Retry in 1 min", { exact: true })).toBeVisible();
});

test("changing the place moves nothing below it", async ({ page }) => {
  await page.goto("/");
  await expect(caption(place(page, "Docs site"), captions.paid)).toBeAttached();
  await heightSettles(page);
  const below = () =>
    page.getByRole("contentinfo").evaluate((it) => it.getBoundingClientRect().top + scrollY);
  const before = await below();
  for (const name of ["VS Code", "GitHub", "SVG file", "Docs site"]) {
    await tab(page, name).click();
    await expect(place(page, name)).toBeVisible();
    expect(await below(), name).toBe(before);
  }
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

  test("the last button opens the playground", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("region", { name: "Try it with your own diagram" })
      .getByRole("link", { name: "Open the playground" })
      .click();
    await expect(page).toHaveURL(/\/playground\/#playground$/);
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
