/**
 * The page's signature entrance: a diagram is printed. Links draw, each part's outline draws, then
 * its flat color slips out of register the way a misaligned plate would.
 */
import { isDashed } from "../diagrams/drawing";
import type { MotionTools } from "./tools";

/** How far apart the first and last parts start, in seconds. */
const SPREAD = 0.55;

/** Slips a part's flat color out from under it, the way a misaligned plate would print. */
export function slip({ gsap }: MotionTools, plate: Element): gsap.core.Timeline {
  return gsap
    .timeline()
    .from(plate, { opacity: 0, duration: 0.12 }, 0)
    .from(plate, { x: 0, y: 0, duration: 0.6, ease: "back.out(2.4)" }, 0);
}

/** Prints one part after `from` seconds: outline, color plate, then whatever is written on it. */
export function pressPart(tools: MotionTools, part: SVGGElement, from: number): gsap.core.Timeline {
  const outlines = [...part.querySelectorAll<SVGGeometryElement>("[stroke]:not(g)")].filter(
    (element) => element.closest("g[stroke]") === null && !isDashed(element),
  );
  const plate = part.querySelector(".slab");
  const print = part.querySelectorAll("text, g > path[transform]:not(.slab)");
  const timeline = tools.gsap.timeline({ delay: from });
  timeline.from(outlines, { drawSVG: "0% 0%", duration: 0.55, ease: "power2.inOut" }, 0);
  timeline.from(print, { opacity: 0, duration: 0.25, stagger: 0.03 }, 0.3);
  // A solid part would show whole before its outline is drawn.
  timeline.from(part.querySelectorAll(".face"), { fillOpacity: 0, duration: 0.4 }, 0);
  if (plate) timeline.add(slip(tools, plate), 0.5);
  return timeline;
}

/**
 * Builds the print-in for one drawing, paused at its blank first frame.
 *
 * @param order Which parts start first: `left` for a drawing that reads across, `top` for one that
 *   reads down.
 */
export function press(
  tools: MotionTools,
  svg: SVGSVGElement,
  order: "left" | "top" = "left",
): gsap.core.Timeline {
  const { gsap } = tools;
  const timeline = gsap.timeline({ paused: true });
  const sheet = svg.getBoundingClientRect();
  const length = Math.max(order === "left" ? sheet.width : sheet.height, 1);
  const startOf = (element: Element) =>
    ((element.getBoundingClientRect()[order] - sheet[order]) / length) * SPREAD;

  for (const link of svg.querySelectorAll<SVGPathElement>("[data-route] path")) {
    const at = 0.25 + startOf(link);
    if (isDashed(link)) timeline.from(link, { opacity: 0, duration: 0.4 }, at);
    else timeline.from(link, { drawSVG: "0% 0%", duration: 0.5, ease: "power2.inOut" }, at);
  }
  for (const part of svg.querySelectorAll<SVGGElement>("[data-node]"))
    timeline.add(pressPart(tools, part, startOf(part)), 0);
  const rest = svg.querySelectorAll(":scope > text, [data-terminal], [data-group], [data-legend]");
  timeline.from(rest, { opacity: 0, duration: 0.35, stagger: 0.03 }, 0.7);
  return timeline;
}
