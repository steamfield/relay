/** Draws a line in from its start, the way a pen would. */
import type { MotionTools } from "./tools";

/** A dashed line's pattern is its dash array, which DrawSVG would overwrite. */
const DASHED = "[stroke-dasharray]";

/** A dashed line fades in instead, in this share of the time. */
const FADE_SHARE = 0.8;

/** Returns the tween that draws `line`, to place on a timeline. */
export function drawLine({ gsap }: MotionTools, line: Element, duration: number): gsap.core.Tween {
  return line.matches(DASHED)
    ? gsap.from(line, { opacity: 0, duration: duration * FADE_SHARE })
    : gsap.from(line, { drawSVG: "0% 0%", duration, ease: "power2.inOut" });
}
