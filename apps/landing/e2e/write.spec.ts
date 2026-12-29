/** The writing section: the agent's session, and the file the reader can edit instead. */

import type { Locator, Page } from "@playwright/test";
import { test as unguarded } from "@playwright/test";
import { caption, captions, jumpTo } from "./support/diagram";
import { footerTop, heightSettles, roomBelow } from "./support/measure";
import { holdFiles } from "./support/network";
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

/** Everything else on the page is much smaller than the compiler, in bytes. */
const COMPILER_SIZE = 1_000_000;

const demo = (page: Page) => page.locator("[data-write-file]");
const agent = (page: Page) => page.locator("[data-write] [data-agent-demo]");
const said = (page: Page) => agent(page).getByRole("group", { name: "Agent’s session" });
const firstReply = "The drawing now shows the order waiting while Payments tries the bank again.";
const lastReply = "Orders now says what it is waiting for: the payment.";
const writer = (page: Page, name: "Ask an agent" | "Write it yourself") =>
  page.getByRole("radio", { name });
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
    .getByRole("region", { name: "Agents draw the system, you review it" })
    .getByRole("link", { name: "a skill" })
    .click();
  await expect(page).toHaveURL(/\/docs\/agents\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Use Relay with a coding agent");
});

/** Opens the page on the file, ready to edit. */
async function openFile(page: Page) {
  await page.goto("/");
  await writer(page, "Write it yourself").check();
  await expect(file(page)).toBeEditable();
}

test("the agent plays first, and the switch gives the reader the file", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await expect(writer(page, "Ask an agent")).toBeChecked();
  await expect(file(page)).toBeHidden();
  await jumpTo(agent(page));
  await expect(agent(page).getByRole("button", { name: "Pause" })).toBeVisible();
  await heightSettles(page);
  const bottom = await footerTop(page);
  await page.clock.runFor(3000);
  await expect(said(page)).toContainText("Show what happens when the bank times out");
  await expect(said(page)).not.toContainText(lastReply);
  // The transcript scrolls to its latest message, and nothing outside it moves.
  expect(await footerTop(page)).toBe(bottom);

  const top = () =>
    page
      .getByRole("heading", { name: "Agents draw the system, you review it" })
      .evaluate((heading) => Math.round(heading.getBoundingClientRect().top + scrollY));
  const before = await top();
  await writer(page, "Write it yourself").check();
  await expect(agent(page)).toBeHidden();
  await expect(file(page)).toHaveValue(FINISHED);
  await expect(file(page)).toBeEditable();
  await expect(parts(page)).toHaveCount(6);
  expect(await top()).toBe(before);
});

test("on a phone the plain drawing leaves no space for a player it doesn't have", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The transcript and drawing share a row on desktop.");
  await page.goto("/");
  await jumpTo(agent(page));
  await expect(agent(page).getByRole("button", { name: "Pause" })).toBeVisible();
  const drawing = agent(page).locator(".relay-map svg:visible");
  await expect(drawing).toContainText("Bank");
  await jumpTo(drawing);
  // Once the transcript has gone by, autoplay can't push the next heading down.
  await expect(agent(page).getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(await roomBelow(drawing, agent(page))).toBeLessThan(64);
});

test("the agent stops while the file is on show, and goes on from there", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await jumpTo(agent(page));
  await expect(agent(page).getByRole("button", { name: "Pause" })).toBeVisible();
  await page.clock.runFor(3000);
  await writer(page, "Write it yourself").check();
  await expect(
    agent(page).getByRole("button", { name: "Play", includeHidden: true }),
  ).toBeAttached();
  // Twice as long as the first reply takes.
  await page.clock.runFor(20_000);
  await expect(agent(page)).not.toContainText(firstReply);
  await writer(page, "Ask an agent").check();
  await jumpTo(agent(page));
  await expect(file(page)).toBeHidden();
  await expect
    .poll(
      async () => {
        await page.clock.runFor(1000);
        return said(page).textContent();
      },
      { intervals: [20], timeout: 20_000 },
    )
    .toContain(firstReply);
});

test("the reader's edits are still there after a look at the agent", {
  tag: "@desktop",
}, async ({ page }) => {
  await openFile(page);
  const edited = FINISHED.replace("bank[Bank]", "bank[Card network]");
  await file(page).fill(edited);
  await expect(parts(page).filter({ hasText: "Card" })).toHaveCount(1);
  const height = () => stage(page).evaluate((host: HTMLElement) => host.offsetHeight);
  const before = await height();
  await writer(page, "Ask an agent").check();
  await heightSettles(page);
  await writer(page, "Write it yourself").check();
  expect(await height()).toBe(before);
  await expect(file(page)).toHaveValue(edited);
  await expect(parts(page).filter({ hasText: "Card" })).toHaveCount(1);
});

test("a story the reader plays waits while its drawing is put away", { tag: "@desktop" }, async ({
  page,
}) => {
  await openFile(page);
  await stage(page).getByRole("button", { name: "Play from start" }).click();
  await expect(caption(stage(page), captions.order)).toBeVisible();
  await writer(page, "Ask an agent").check();
  await expect(
    stage(page).getByRole("button", { name: "Continue", includeHidden: true }),
  ).toHaveCount(1);
  await writer(page, "Write it yourself").check();
  await expect(stage(page).getByRole("button", { name: "Continue" })).toBeVisible();
});

test("a choice while parts are moving leaves every part in its place", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFile(page);
  await revision(page, "Parts").click();
  const expected = await places(stage(page));
  expect(Object.keys(expected)).toEqual(["shop", "orders", "payments", "bank", "db", "mail"]);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("about:blank");
  await openFile(page);
  await jumpTo(stage(page));
  await revision(page, "Flowchart").click();
  await expect(stage(page).locator("svg:visible").getByText("someone else’s")).toHaveCount(0);
  await revision(page, "Parts").click();
  await expect.poll(() => places(stage(page))).toEqual(expected);
  await expect(file(page)).toHaveValue(/%%@kind mail worker\n```$/);
});

test("the compiler loads only when the reader enters the file", { tag: "@desktop" }, async ({
  page,
}) => {
  const sizes: Promise<number>[] = [];
  page.on("response", (response) => {
    if (/\.js$/.test(response.url())) sizes.push(response.body().then((body) => body.length));
  });
  await openFile(page);
  await jumpTo(stage(page));
  await page.waitForLoadState("networkidle");
  const before = await Promise.all(sizes);
  expect(before.length).toBeGreaterThan(0);
  expect(Math.max(...before)).toBeLessThan(COMPILER_SIZE);
  await file(page).focus();
  await expect
    .poll(async () => Math.max(...(await Promise.all(sizes))))
    .toBeGreaterThan(COMPILER_SIZE);
});

test.describe("the reader's edits", () => {
  // The section opens on the finished file, with nothing left to wait for.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("renaming a part in the file renames it in the drawing", async ({ page }) => {
    await openFile(page);
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await file(page).fill(FINISHED.replace("bank[Bank]", "bank[Card network]"));
    await expect(parts(page).filter({ hasText: "Card" })).toHaveCount(1);
    await expect(parts(page).filter({ hasText: "Bank" })).toHaveCount(0);
    await expect(revision(page, "Steps")).not.toHaveAttribute("aria-current", "step");
  });

  test("a broken line is named and keeps the drawing until it is fixed", async ({ page }) => {
    await openFile(page);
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
    await openFile(page);
    await file(page).fill("```mermaid\nflowchart LR\n  a[Shop --> b\n```");
    await expect(lineNote(page)).toHaveText(
      "Line 3: Unclosed node label: the `[` has no closing `]`.",
    );
    await expect(demo(page).getByText(/^Add \] to close it\. The drawing shows/)).toBeVisible();
  });

  test("a drawing that arrives after a newer choice is dropped", async ({ page }) => {
    await openFile(page);
    await expect(caption(stage(page), captions.paid)).toBeVisible();
    await stage(page).evaluate((host) =>
      new MutationObserver(() => {
        if (host.textContent?.includes("Card")) host.dataset.drewOldEdit = "";
      }).observe(host, { childList: true, subtree: true }),
    );
    const scripts = await holdFiles(page, "**/*.js");
    await file(page).fill(FINISHED.replace("bank[Bank]", "bank[Card network]"));
    await expect(demo(page).getByText("Loading the compiler.")).toBeVisible();
    await revision(page, "Parts").click();
    scripts.release();
    // This edit is compiled after the dropped one, so its drawing says the wait is over.
    await file(page).fill(FINISHED.replace("[Receipts]", "[Emails]"));
    await expect(parts(page).filter({ hasText: "Emails" })).toHaveCount(1);
    await expect(stage(page)).not.toHaveAttribute("data-drew-old-edit");
  });

  test("a window made narrow and wide again leaves no extra room", {
    tag: "@desktop",
  }, async ({ page }) => {
    await openFile(page);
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
    await openFile(page);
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
    await openFile(page);
    await page.getByRole("button", { name: "Copy file" }).click();
    await expect(demo(page).getByText(/^Copying is blocked here/)).toBeVisible();
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(FINISHED);
  },
);

unguarded("says so when the compiler can't load", { tag: "@desktop" }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFile(page);
  await expect(page.getByRole("button", { name: "Copy file" })).toBeVisible();
  await page.route("**/*.js", (route) => route.abort());
  await file(page).fill("# Empty");
  await expect(demo(page).getByText(/^The compiler didn’t load/)).toBeVisible();
});

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("the agent's session, the finished file and its drawing are there, with no buttons that do nothing", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(said(page)).toContainText(lastReply);
    await expect(writer(page, "Ask an agent")).toBeHidden();
    await expect(file(page)).toHaveValue(FINISHED);
    await expect(parts(page)).toHaveCount(6);
    await expect(stage(page).getByText(captions.timeout)).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy file" })).toBeHidden();
  });
});
