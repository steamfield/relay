import { prefersReducedMotion } from "../motion/reduced";

/** Scrolls to an element, for a press whose result would otherwise happen off screen. */
export function bringIntoView(element: HTMLElement): void {
  const { top, bottom } = element.getBoundingClientRect();
  const visible = Math.min(bottom, innerHeight) - Math.max(top, 0);
  if (visible >= innerHeight / 2) return;
  element.scrollIntoView({
    block: "start",
    behavior: prefersReducedMotion() ? "instant" : "smooth",
  });
}
