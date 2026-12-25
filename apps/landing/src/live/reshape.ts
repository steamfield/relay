/**
 * Moves a chart into its next version, shape by shape. A chart has no parts to follow, but a changed
 * number leaves it with the same shapes in the same order, so each one goes to its new place and size.
 */
import type { MotionTools } from "../motion/tools";

const PLACES = [
  "x",
  "y",
  "width",
  "height",
  "cx",
  "cy",
  "r",
  "x1",
  "y1",
  "x2",
  "y2",
  "d",
  "points",
  "transform",
];

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

/** An arc's two flags. They are either 0 or 1, so an arc whose flags changed can't move there. */
const arcFlags = (value: string) =>
  [...value.matchAll(/a([^a-z]*)/gi)].map(([, arc = ""]) => arc.match(NUMBER)?.slice(3, 5).join());

const isMovable = (from: string, to: string) =>
  from.replace(NUMBER, "#") === to.replace(NUMBER, "#") &&
  String(arcFlags(from)) === String(arcFlags(to));

/**
 * Builds the movement from `before`, or nothing when the two drawings aren't made of the same shapes.
 *
 * @param before The last drawing, which may be off the page already.
 */
export function reshape(
  { gsap }: MotionTools,
  before: SVGSVGElement,
  svg: SVGSVGElement,
): gsap.core.Timeline | undefined {
  const old = [...before.querySelectorAll("*")];
  const shapes = [...svg.querySelectorAll("*")];
  if (old.length !== shapes.length) return undefined;
  const timeline = gsap.timeline({ paused: true });
  for (const [index, shape] of shapes.entries()) {
    const was = old[index];
    if (was?.tagName !== shape.tagName) return undefined;
    const from: Record<string, string> = {};
    for (const name of PLACES) {
      const start = was.getAttribute(name);
      const end = shape.getAttribute(name);
      if (start === end) continue;
      if (start === null || end === null || !isMovable(start, end)) return undefined;
      from[name] = start;
    }
    if (Object.keys(from).length > 0)
      timeline.from(shape, { attr: from, duration: 0.8, ease: "power3.inOut" }, 0);
  }
  return timeline;
}
