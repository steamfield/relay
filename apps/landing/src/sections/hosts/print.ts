/** Prints the chosen place: its surroundings appear, then its drawing goes on the page. */
import { press } from "../../motion/press";
import type { MotionTools } from "../../motion/tools";

/** The reader asked for this one, so it prints faster than the page's own entrances. */
const PRESS_SPEED = 1.7;

function drawingIn(panel: HTMLElement): SVGSVGElement | undefined {
  return [...panel.querySelectorAll<SVGSVGElement>("svg[data-layout]")].find(
    (svg) => svg.getClientRects().length > 0,
  );
}

/** Plays the panel's entrance and returns it, so the next choice can cut it short. */
export function printPanel(tools: MotionTools, panel: HTMLElement): gsap.core.Timeline {
  const timeline = tools.gsap.timeline();
  const surroundings = panel.querySelectorAll("[data-surroundings]");
  if (surroundings.length > 0)
    timeline.from(surroundings, { opacity: 0, duration: 0.3, stagger: 0.06 }, 0);

  const drawing = drawingIn(panel);
  if (drawing) {
    timeline.add(press(tools, drawing).timeScale(PRESS_SPEED).paused(false), 0.05);
    // A waiting part is solid amber, which would otherwise be there before its outline.
    const parts = drawing.querySelectorAll("[data-node]");
    timeline.from(parts, { opacity: 0, duration: 0.2, stagger: 0.05 }, 0.05);
  }

  // Mermaid's drawing is shown exactly as it is, so it is uncovered whole.
  const sheet = panel.querySelector("[data-sheet]");
  if (sheet)
    timeline.fromTo(
      sheet,
      { clipPath: "inset(0% 100% 0% 0%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 0.6,
        ease: "power3.inOut",
        clearProps: "clipPath",
      },
      0.05,
    );
  return timeline;
}
