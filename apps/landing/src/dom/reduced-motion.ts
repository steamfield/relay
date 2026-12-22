/** Whether the reader has asked for reduced motion. */

/** Matches while motion is allowed. */
export const MOTION_OK_QUERY = "(prefers-reduced-motion: no-preference)";

/** True when the reader prefers reduced motion. */
export function prefersReducedMotion(): boolean {
  return !matchMedia(MOTION_OK_QUERY).matches;
}
