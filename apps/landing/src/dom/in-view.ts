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

/** Scrolls to an element, for a press whose result would otherwise happen off screen. */
export function bringIntoView(element: HTMLElement): void {
  const { top, bottom, height } = element.getBoundingClientRect();
  const visible = Math.min(bottom, innerHeight) - Math.max(top, 0);
  if (enoughInView(visible, height, innerHeight)) return;
  element.scrollIntoView({
    block: "start",
    behavior: prefersReducedMotion() ? "instant" : "smooth",
  });
}
