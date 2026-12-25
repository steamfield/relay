/** Finds the page's diagrams and reads what they show. */
import { expect, type Locator, type Page } from "@playwright/test";

/** A whole demo takes about 20 seconds of real playback. */
export const DEMO_TIMEOUT = 45_000;

export const hero = (page: Page) => page.locator("[data-hero]");
export const tour = (page: Page) => page.locator("[data-tour-diagram]");
export const viewTitle = (demo: Locator) =>
  demo.getByRole("navigation", { name: "Diagram views" }).getByRole("heading");
export const caption = (demo: Locator, text: string) =>
  demo.getByRole("heading", { name: text, exact: true });

export const captions = {
  order: "A customer places an order",
  timeout: "The bank doesn’t answer, so the order waits",
  retry: "A minute later the retry goes through",
  queued: "The charge waits in the retry queue",
  paid: "The order closes and the receipt goes out",
};

/** Scrolls straight to an element, the way a reader's scrollbar would. */
export async function jumpTo(target: Locator): Promise<void> {
  await target.evaluate((element) =>
    element.scrollIntoView({ block: "start", behavior: "instant" }),
  );
}

/** Puts the tab in the background or brings it back, which a headless browser can't do for real. */
export async function setTabHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate(
    (state) => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    },
    hidden ? "hidden" : "visible",
  );
}

/**
 * Puts the tab in the background in the frame that first shows `target`. Asking from out here could take
 * longer than what is on its way.
 */
export async function hideTabOnceShown(target: Locator): Promise<void> {
  await target.evaluate(
    (element) =>
      new Promise<void>((resolve) => {
        const look = () => {
          if (!element.checkVisibility({ visibilityProperty: true }))
            return requestAnimationFrame(look);
          Object.defineProperty(document, "visibilityState", {
            value: "hidden",
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          resolve();
        };
        look();
      }),
  );
}

/** Waits for a demo to play to its end, by what it shows. */
export async function expectPaid(demo: Locator): Promise<void> {
  await expect(demo.getByText("Complete · Step 5 of 5")).toBeVisible({ timeout: DEMO_TIMEOUT });
  await expect(caption(demo, captions.paid)).toBeVisible();
  await expect(viewTitle(demo)).toHaveText("Checkout");
}
