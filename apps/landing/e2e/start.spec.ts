/** What a visitor can do next: open the playground, install Relay, or read the docs. */
import { test as unguarded } from "@playwright/test";
import { footerTop, heightSettles } from "./support/measure";
import { openedBy } from "./support/playground";
import { expect, test } from "./support/test";

const INSTALL = "npm install @steamfield/relay";

test("the last button opens the playground in a new tab", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  const button = page
    .getByRole("region", { name: "Try it with your own diagram" })
    .getByRole("link", { name: "Open the playground" });
  const playground = await openedBy(page, button);
  await expect(playground).toHaveURL(/\/playground\/$/);
  await expect(playground).toHaveTitle(/playground/i);
});

for (const place of ["Animated system diagrams from Mermaid", "Try it with your own diagram"]) {
  test(`the install command under “${place}” is copied as it is written`, async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(
      isMobile && place !== "Try it with your own diagram",
      "A phone's first screen has no command",
    );
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    const section = page.getByRole("region", { name: place });
    await expect(section.getByText(INSTALL, { exact: true })).toBeVisible();
    const button = section.getByRole("button", { name: "Copy", exact: true });
    // Analytics counts presses of whatever has this attribute.
    await expect(button).toHaveAttribute("data-copy-install");
    await button.click();
    await expect(section.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(INSTALL);
  });
}

// The page logs the refusal, which the shared `test` would not allow.
unguarded(
  "where the browser refuses the clipboard, the install command is selected and nothing says it was copied",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("Refused"));
    });
    await page.goto("/");
    const section = page.getByRole("region", { name: "Try it with your own diagram" });
    const button = section.locator("[data-copy-install]");
    await button.click();
    await expect(button).toHaveText("Selected");
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(INSTALL);
  },
);

test("Get started opens the first page of the docs", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Try it with your own diagram" })
    .getByRole("link", { name: "Get started" })
    .click();
  await expect(page).toHaveURL(/\/docs\/getting-started\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Get started");
});

test("the picture for a shared link has the size its tags promise", { tag: "@desktop" }, async ({
  request,
}) => {
  const response = await request.get("/og.png");
  expect(response.headers()["content-type"]).toBe("image/png");
  const picture = await response.body();
  // A PNG says its width and height right after its first 16 bytes.
  expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(picture.length).toBeLessThan(300_000);
});

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("both install commands are there, with no button that does nothing", async ({ page }) => {
    await page.goto("/");
    const commands = page.getByText(INSTALL, { exact: true });
    await expect(commands).toHaveCount(2);
    for (const command of await commands.all()) await expect(command).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy", exact: true })).toHaveCount(0);
  });
});

test("an ordinary Mermaid flowchart is drawn beside its source", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const start = page.getByRole("region", { name: "Try it with your own diagram" });
  const source = start.getByRole("figure", { name: /^A Mermaid flowchart/ });
  await expect(source).toContainText("customer -->|Emails| front-desk");
  await expect(source).toContainText("front-desk --- visits");
  await expect(source).not.toContainText("%%@");

  const drawing = start.locator(".relay-map svg:visible");
  await expect(drawing.locator("[data-node]")).toHaveText([
    "Customer",
    "Front desk",
    /^Can it\s*wait\?$/,
    /^Engineer\s*on call$/,
    /^Booked\s*visits$/,
  ]);
  const links = drawing.locator("[data-route]");
  await expect(links).toHaveCount(6);
  await expect(drawing.getByText("Calls", { exact: true })).toBeVisible();
  await expect(drawing.getByText("Emails", { exact: true })).toBeVisible();
});

test("changing the example shows its own source, and moves nothing on a wide page", async ({
  page,
}, { project }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await heightSettles(page);
  const before = await footerTop(page);
  const start = page.getByRole("region", { name: "Try it with your own diagram" });
  await start.getByRole("radio", { name: "Sequence" }).check();
  await expect(start.getByRole("figure", { name: /^A Mermaid sequence diagram/ })).toBeVisible();
  await expect(start.getByRole("figure", { name: /^A Mermaid flowchart/ })).toHaveCount(0);
  if (project.name === "desktop") expect(await footerTop(page)).toBe(before);
});
