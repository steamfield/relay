/** Playground, which every link to an example opens beside the page. */
import type { Locator, Page } from "@playwright/test";
import { expect } from "./test";

/** Presses `link` and returns the tab it opens. The page itself has to stay where it is. */
export async function openedBy(page: Page, link: Locator): Promise<Page> {
  const address = page.url();
  const [playground] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await playground.waitForLoadState();
  expect(page.url()).toBe(address);
  return playground;
}

/** What Playground's editor holds. */
export const sourceIn = (playground: Page) =>
  playground.getByRole("textbox", { name: "Diagram source" });
