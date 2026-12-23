/** The end of the page draws an ordinary Mermaid flowchart and sends the reader to the playground. */
import { footerTop, heightSettles } from "./support/measure";
import { expect, test } from "./support/test";

test("the last button opens the playground", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Try it with your own diagram" })
    .getByRole("link", { name: "Open the playground" })
    .click();
  await expect(page).toHaveURL(/\/playground\/#playground$/);
  await expect(page).toHaveTitle(/playground/i);
});

test("an ordinary Mermaid flowchart is drawn beside its source", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const start = page.getByRole("region", { name: "Try it with your own diagram" });
  const source = start.getByRole("figure", { name: /^An ordinary Mermaid flowchart/ });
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
  await expect(
    start.getByRole("figure", { name: /^An ordinary Mermaid sequence diagram/ }),
  ).toBeVisible();
  await expect(start.getByRole("figure", { name: /^An ordinary Mermaid flowchart/ })).toHaveCount(
    0,
  );
  if (project.name === "desktop") expect(await footerTop(page)).toBe(before);
});
