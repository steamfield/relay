/** Whether enough of an element is on screen to follow what happens in it. */
import { prefersReducedMotion } from "./reduced-motion";

/** Share of the element that has to show, or of the viewport for an element taller than it. */
const SHARE = 0.5;

/** @param visible How many pixels of the element's height are on screen. */
export function enoughInView(visible: number, height: number, viewport: number): boolean {
  return visible > 0 && visible >= Math.min(height, viewport) * SHARE;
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
