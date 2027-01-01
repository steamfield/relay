/** The kinds of diagram: the pointer's tour of four of them, then the reader's own picks and edits. */
import type { Page } from "@playwright/test";
import { DEMO_TIMEOUT, jumpTo } from "./support/diagram";
import { openedBy } from "./support/playground";
import { expect, test } from "./support/test";

const demo = (page: Page) => page.locator("[data-kinds-demo]");
const stage = (page: Page) => page.locator("[data-kinds-stage]");
const file = (page: Page) => demo(page).getByRole("textbox", { name: "Mermaid" });
const tab = (page: Page, name: string) => demo(page).getByRole("tab", { name, exact: true });
/** The words in the drawing on screen. The drawing itself is hidden from assistive technology. */
const words = (page: Page, text: string) =>
  stage(page).locator("svg[data-layout]:visible").getByText(text, { exact: true });

const EVERY_KIND = {
  Gantt: "Cabinets",
  "XY chart": "Aug",
  State: "Approved",
  Mindmap: "Conference",
  "Data model": "LOAN",
  Sequence: "Check in",
  Flowchart: "Urgent?",
  Class: "Notifier",
  Pie: "42%",
  Timeline: "Growing",
  "Git graph": "refunds",
};

test.describe("the pointer's tour", { tag: "@desktop" }, () => {
  test.describe.configure({ timeout: 90_000 });

  test("changes a file and its drawing, and ends with the last file the reader's", async ({
    page,
  }) => {
    await page.goto("/");
    await jumpTo(stage(page));
    await expect(file(page)).toHaveValue(/after out, 9d/, { timeout: DEMO_TIMEOUT });
    await expect(words(page, "4 to 12 Mar")).toBeVisible();
    await expect(tab(page, "Pie")).toHaveAttribute("aria-selected", "true", {
      timeout: DEMO_TIMEOUT,
    });
    await expect(words(page, "34")).toBeVisible({ timeout: DEMO_TIMEOUT });
    await expect(demo(page)).toHaveAttribute("data-demo", "done", { timeout: DEMO_TIMEOUT });
    await expect(file(page)).toBeEditable();
  });

  test("a press in the middle of an edit finishes it and leaves the file to the reader", async ({
    page,
  }) => {
    await page.goto("/");
    await jumpTo(stage(page));
    await expect(tab(page, "State")).toHaveAttribute("aria-selected", "true", {
      timeout: DEMO_TIMEOUT,
    });
    await expect(file(page)).toHaveValue(/Refused --> R/, { timeout: DEMO_TIMEOUT });
    await file(page).click();
    await expect(file(page)).toHaveValue(/Refused --> Requested: ask again$/);
    await expect(words(page, "ask again")).toBeVisible();
    await expect(file(page)).toBeEditable();
  });
});

test.describe("the reader's turn", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("every kind opens with its own file and drawing", async ({ page }) => {
    await page.goto("/");
    for (const [name, text] of Object.entries(EVERY_KIND)) {
      await tab(page, name).click();
      await expect(words(page, text).first()).toBeVisible();
      await expect(demo(page).getByRole("tabpanel", { name, exact: true })).toBeVisible();
    }
  });

  test("a changed number redraws a chart, and Reset puts it back", async ({ page }) => {
    await page.goto("/");
    await tab(page, "Pie").click();
    const source = await file(page).inputValue();
    await file(page).fill(source.replace("42", "80"));
    await expect(words(page, "80")).toBeVisible({ timeout: DEMO_TIMEOUT });
    await demo(page).getByRole("button", { name: "Reset" }).click();
    await expect(file(page)).toHaveValue(source);
    await expect(words(page, "42")).toBeVisible();
    await expect(demo(page).getByRole("button", { name: "Reset" })).toBeHidden();
  });

  test("a broken line is named by its number in the file", async ({ page }) => {
    await page.goto("/");
    await tab(page, "Flowchart").click();
    await file(page).fill("flowchart LR\n  a[Shop --> b");
    await expect(demo(page).getByText(/^Line 2: Unclosed node label/)).toBeVisible({
      timeout: DEMO_TIMEOUT,
    });
    await expect(words(page, "Urgent?")).toBeVisible();
    await tab(page, "Pie").click();
    await expect(demo(page).getByText(/^Line 2:/)).toBeHidden();
  });

  test("Open in Playground takes the reader's version along", { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.goto("/");
    await tab(page, "Pie").click();
    await file(page).fill('pie\n  "Tea" : 3\n  "Coffee" : 5');
    const link = demo(page).getByRole("link", { name: "Open in Playground" });
    const before = await link.getAttribute("href");
    await file(page).fill('pie\n  "Tea" : 3\n  "Cocoa" : 5');
    await expect(link).not.toHaveAttribute("href", before ?? "");
    const playground = await openedBy(page, link);
    await expect(playground.getByText("Cocoa").first()).toBeVisible();
  });
});

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("every kind's drawing is on the page", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("[data-kinds]");
    for (const text of Object.values(EVERY_KIND))
      await expect(
        section.locator("svg[data-layout]:visible").getByText(text, { exact: true }).first(),
      ).toBeVisible();
  });
});
