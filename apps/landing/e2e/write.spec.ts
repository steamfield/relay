/** The writing section: an agent's three edits, then the reader's own. */

import type { Locator, Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import { caption, captions, DEMO_TIMEOUT, jumpTo } from "./support/diagram";
import { heightSettles, watchShift } from "./support/measure";
import { expect, test } from "./support/test";

const FINISHED = `# Checkout

\`\`\`mermaid
flowchart LR
  shop[Shop] ==> orders[Orders]
  orders ==> payments[Payments]
  payments ==> bank[Bank]
  orders --> db[(Orders DB)]
  orders -.-> mail[Receipts]

  %%@relay 1
  %%@kind shop client
  %%@kind bank external
  %%@kind mail worker
  %%@poster paid
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order"
  %%@state orders running
  %%@then
  %%@send orders -> db "Save"
  %%@state db done "Open"
  %%@step charge "Payments asks the bank to charge the card"
  %%@send orders -> payments "Charge"
  %%@state payments running
  %%@step timeout "The bank doesn’t answer, so the order waits"
  %%@send payments -> bank "Charge" blocked
  %%@state payments waiting "Retry in 1 min"
  %%@state orders waiting "Open"
  %%@step retry "A minute later the retry goes through"
  %%@send payments -> bank "Retry"
  %%@state payments running
  %%@then
  %%@send bank -> payments "Paid"
  %%@state payments done "Paid"
  %%@step paid "The order closes and the receipt goes out"
  %%@send payments -> orders "Paid"
  %%@state orders done "Closed"
  %%@then
  %%@send orders -> db "Close"
  %%@send orders -> mail "Send"
  %%@state db done "Closed"
  %%@state mail done "Sent"
\`\`\``;

/** What the agent starts from. */
const EMPTY = "# Checkout\n\n```mermaid\n```";

/** Everything else on the page is much smaller than the compiler, in bytes. */
const COMPILER_SIZE = 1_000_000;

const demo = (page: Page) => page.locator("[data-write-demo]");
const stage = (page: Page) => page.locator("[data-write-stage]");
const file = (page: Page) => page.getByRole("textbox", { name: "checkout.md" });
const revision = (page: Page, name: string) =>
  demo(page).getByRole("button", { name, exact: true }).first();
/** The parts drawn on the stage. The drawing itself is hidden from assistive technology. */
const parts = (page: Page) => stage(page).locator("[data-node]:visible");
const lineNote = (page: Page) => demo(page).getByText(/^Line \d+:/);

/** Where each part sits on the stage, to the nearest pixel. */
function places(drawing: Locator): Promise<Record<string, number[]>> {
  return drawing.evaluate((host) => {
    const origin = host.getBoundingClientRect();
    const parts = [...host.querySelectorAll<SVGGElement>("[data-node]")].map((part) => {
      const box = part.querySelector(".face")?.getBoundingClientRect() ?? new DOMRect();
      const at = [box.left - origin.left, box.top - origin.top, box.width, box.height];
      return [part.dataset.node, at.map(Math.round)] as const;
    });
    return Object.fromEntries(parts.filter(([, [, , width]]) => width !== 0));
  });
}

test("what it says about agents leads to how to set one up", { tag: "@desktop" }, async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Write diagrams by hand or with an agent" })
    .getByRole("link", { name: "run the relay command" })
    .click();
  await expect(page).toHaveURL(/\/docs\/agents\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Use Relay with a coding agent");
});

test.describe("the agent's session", { tag: "@desktop" }, () => {
  test.describe.configure({ timeout: 90_000 });

  test("ends with the finished file and its story played, and moves nothing else", async ({
    page,
  }) => {
    const shift = await watchShift(page);
    await page.goto("/");
    await jumpTo(demo(page));
    await expect(revision(page, "Flowchart")).toHaveAttribute("aria-current", "step");
    await expect(parts(page)).toContainText([
      "Shop",
      "Orders",
      "Payments",
      "Bank",
      "Orders DB",
      "Receipts",
    ]);
    await expect(stage(page).getByText("someone else’s").first()).toBeHidden();
    await expect(revision(page, "Parts")).toHaveAttribute("aria-current", "step");
    await expect(stage(page).locator("svg:visible").getByText("someone else’s")).toBeVisible();
    await expect(stage(page).getByText("Complete · Step 5 of 5")).toBeVisible({
      timeout: DEMO_TIMEOUT,
    });
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await expect(file(page)).toHaveValue(FINISHED);
    await expect(file(page)).toBeEditable();
    expect(await shift()).toBeLessThan(0.02);
  });

  test("a press while the agent types finishes that edit and hands over the file", async ({
    page,
  }) => {
    await page.goto("/");
    await jumpTo(demo(page));
    await expect(file(page)).toHaveValue(/%%@step order/, { timeout: DEMO_TIMEOUT });
    await expect(file(page)).not.toHaveValue(FINISHED, { timeout: 1 });
    await file(page).click();
    await expect(file(page)).toHaveValue(FINISHED);
    await expect(file(page)).toBeFocused();
    await expect(stage(page).getByText("Preview · Step 5 of 5")).toBeVisible();
  });

  test("Tab passes Watch again and takes over at the first revision", async ({ page }) => {
    await page.goto("/");
    await jumpTo(demo(page));
    await expect(revision(page, "Flowchart")).toHaveAttribute("aria-current", "step");
    await demo(page).getByRole("button", { name: "Watch again" }).focus();
    await expect(file(page)).not.toBeEditable();
    await page.keyboard.press("Tab");
    await expect(revision(page, "Flowchart")).toBeFocused();
    await expect(file(page)).toBeEditable({ timeout: 1000 });
  });

  test("a press or a choice while parts are moving leaves every part in its place", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await revision(page, "Parts").click();
    const expected = await places(stage(page));
    expect(Object.keys(expected)).toEqual(["shop", "orders", "payments", "bank", "db", "mail"]);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    // A reload can put the old scroll position back after the jump, with the demo out of sight.
    await page.goto("about:blank");
    await page.goto("/");
    await jumpTo(demo(page));
    await expect(revision(page, "Parts")).toHaveAttribute("aria-current", "step", {
      timeout: DEMO_TIMEOUT,
    });
    await expect(stage(page).locator("svg:visible").getByText("someone else’s")).toBeAttached();
    await file(page).click();
    expect(await places(stage(page))).toEqual(expected);
    await revision(page, "Flowchart").click();
    await revision(page, "Parts").click();
    await expect.poll(() => places(stage(page))).toEqual(expected);
    await expect(file(page)).toHaveValue(/%%@kind mail worker\n```$/);
  });

  test("needs no compiler, which loads when the reader enters the file", async ({ page }) => {
    const sizes: Promise<number>[] = [];
    page.on("response", (response) => {
      if (/\.js$/.test(response.url())) sizes.push(response.body().then((body) => body.length));
    });
    await page.goto("/");
    await jumpTo(demo(page));
    await expect(stage(page).getByRole("button", { name: "Pause" })).toBeVisible({
      timeout: DEMO_TIMEOUT,
    });
    const before = await Promise.all(sizes);
    expect(before.length).toBeGreaterThan(0);
    expect(Math.max(...before)).toBeLessThan(COMPILER_SIZE);
    await file(page).focus();
    await expect
      .poll(async () => Math.max(...(await Promise.all(sizes))))
      .toBeGreaterThan(COMPILER_SIZE);
  });
});

test.describe("on a phone, where the drawing is below the file", { tag: "@desktop" }, () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const drawing = (page: Page) => stage(page).locator(".relay-map svg:visible");

  test("the session waits for the drawing to be seen", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    await expect(page.locator("[data-write]").getByText("Watch again")).toBeAttached();
    await jumpTo(page.locator("[data-write]"));
    await expect(file(page)).toBeInViewport();
    await expect(file(page)).toHaveValue(EMPTY);
    await page.clock.runFor(10_000);
    await expect(file(page)).toHaveValue(EMPTY);
    await jumpTo(stage(page));
    await expect(file(page)).toHaveValue(/shop\[Shop\]/);
  });

  test("Watch again brings the drawing into view and plays", async ({ page }) => {
    await page.goto("/");
    await jumpTo(page.locator("[data-write]"));
    await revision(page, "Parts").click();
    await expect(drawing(page)).not.toBeInViewport({ ratio: 0.5 });
    await demo(page).getByRole("button", { name: "Watch again" }).click();
    await expect(drawing(page)).toBeInViewport({ ratio: 0.5 });
    await expect(revision(page, "Flowchart")).toHaveAttribute("aria-current", "step");
  });
});

test.describe("the reader's edits", () => {
  // The section opens on the finished file, with nothing left to wait for.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("renaming a part in the file renames it in the drawing", async ({ page }) => {
    await page.goto("/");
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await file(page).fill(FINISHED.replace("bank[Bank]", "bank[Card network]"));
    await expect(parts(page).filter({ hasText: "Card" })).toHaveCount(1);
    await expect(parts(page).filter({ hasText: "Bank" })).toHaveCount(0);
    await expect(revision(page, "Steps")).not.toHaveAttribute("aria-current", "step");
  });

  test("a broken line is named and keeps the drawing until it is fixed", async ({ page }) => {
    await page.goto("/");
    await file(page).fill(FINISHED.replace("shop -> orders", "shop -> warehouse"));
    await expect(lineNote(page)).toHaveText(/^Line 17: .*warehouse/);
    await expect(
      demo(page).getByText("The drawing shows the last version that worked."),
    ).toBeVisible();
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await file(page).fill(FINISHED.replace("[Receipts]", "[Emails]"));
    await expect(parts(page).filter({ hasText: "Emails" })).toHaveCount(1);
    await expect(lineNote(page)).toHaveCount(0);
  });

  test("a flowchart Relay can't read is explained by its line", async ({ page }) => {
    await page.goto("/");
    await file(page).fill("```mermaid\nflowchart LR\n  a[Shop --> b\n```");
    await expect(lineNote(page)).toHaveText(/^Line 3: Unclosed node label.*Add `]` to close it\.$/);
  });

  test("a drawing that arrives after a newer choice is dropped", async ({ page }) => {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.goto("/");
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await stage(page).evaluate((host) =>
      new MutationObserver(() => {
        if (host.textContent?.includes("Card")) host.dataset.drewOldEdit = "";
      }).observe(host, { childList: true, subtree: true }),
    );
    await page.route("**/*.js", async (route) => {
      await released;
      await route.continue();
    });
    await file(page).fill(FINISHED.replace("bank[Bank]", "bank[Card network]"));
    await expect(demo(page).getByText("Loading the compiler.")).toBeVisible();
    await revision(page, "Parts").click();
    release();
    // This edit is compiled after the dropped one, so its drawing says the wait is over.
    await file(page).fill(FINISHED.replace("[Receipts]", "[Emails]"));
    await expect(parts(page).filter({ hasText: "Emails" })).toHaveCount(1);
    await expect(stage(page)).not.toHaveAttribute("data-drew-old-edit");
  });

  test("a window made narrow and wide again leaves no extra room", {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.goto("/");
    await heightSettles(page);
    const height = () => stage(page).evaluate((host: HTMLElement) => host.offsetHeight);
    const before = await height();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(height).not.toBe(before);
    await heightSettles(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(height).toBe(before);
  });

  test("Copy file puts the whole file on the clipboard and says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByRole("button", { name: "Copy file" }).click();
    await expect(demo(page).getByText("Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FINISHED);
  });
});

// The page logs what these two run into, which the shared `test` would refuse.
unguarded(
  "Copy file selects the file where the browser refuses the clipboard",
  {
    tag: "@desktop",
  },
  async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("Refused"));
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Copy file" }).click();
    await expect(demo(page).getByText(/^Copying is blocked here/)).toBeVisible();
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(FINISHED);
  },
);

unguarded("says so when the compiler can't load", { tag: "@desktop" }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Copy file" })).toBeVisible();
  await page.route("**/*.js", (route) => route.abort());
  await file(page).fill("# Empty");
  await expect(demo(page).getByText(/^The compiler didn’t load/)).toBeVisible();
});

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("the finished file and its drawing are there, with no buttons that do nothing", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(file(page)).toHaveValue(FINISHED);
    await expect(parts(page)).toHaveCount(6);
    await expect(stage(page).getByText(captions.timeout)).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy file" })).toBeHidden();
  });
});
