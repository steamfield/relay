/** Holds back files a page asks for, so a spec can look at the page before they arrive. */
import type { Page } from "@playwright/test";

/**
 * Holds back the files that match, until `release`.
 *
 * @param files What `page.route` takes: a pattern for the whole address, or a glob.
 * @returns `requested` resolves when the page first asks for one of them after this call.
 */
export async function holdFiles(page: Page, files: RegExp | string) {
  const held = Promise.withResolvers<void>();
  await page.route(files, async (route) => {
    await held.promise;
    await route.continue();
  });
  const requested = page.waitForRequest(files);
  // Not every spec waits for the request. One that does still gets the error from `requested`.
  requested.catch(() => {});
  return { requested, release: () => held.resolve() };
}
