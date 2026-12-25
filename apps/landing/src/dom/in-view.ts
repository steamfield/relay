/** Whether an element is on screen, or about to be. */
import { prefersReducedMotion } from "./reduced-motion";

/** Share of the element that has to show, or of the viewport for an element taller than it. */
const SHARE = 0.5;

/** The share of an element's own height that has to show. */
export function shareToShow(height: number, viewport: number): number {
  return height > 0 ? (Math.min(height, viewport) * SHARE) / height : SHARE;
}

/** @param visible How many pixels of the element's height are on screen. */
export function enoughInView(visible: number, height: number, viewport: number): boolean {
  return visible > 0 && visible >= Math.min(height, viewport) * SHARE;
}

/** Resolves once the reader is less than a screen away from an element. */
export function whenNear(element: Element): Promise<void> {
  return new Promise((resolve) => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        resolve();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(element);
  });
}

/** How many pixels of an element's height lie between the header's lower edge and the window's. */
export function shownBelow(
  header: number,
  { top, bottom }: Pick<DOMRect, "top" | "bottom">,
  viewport: number,
): number {
  return Math.max(0, Math.min(bottom, viewport) - Math.max(top, header));
}

/** The height the header covers, which is also what the browser leaves free when it scrolls to something. */
function headerHeight(): number {
  const { scrollPaddingTop } = getComputedStyle(document.documentElement);
  return Number.parseFloat(scrollPaddingTop) || 0;
}

/**
 * Scrolls to an element, for a press whose result would otherwise happen off screen. What the header
 * covers doesn't count as shown.
 */
export function bringIntoView(element: HTMLElement): void {
  const box = element.getBoundingClientRect();
  // The share is of the whole window, as it is for whether a demo may play, so what counts as enough here plays.
  if (enoughInView(shownBelow(headerHeight(), box, innerHeight), box.height, innerHeight)) return;
  element.scrollIntoView({
    block: "start",
    behavior: prefersReducedMotion() ? "instant" : "smooth",
  });
}
