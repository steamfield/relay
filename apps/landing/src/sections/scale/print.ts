/** Prints a tall drawing from the top down in a fixed time, and leaves it as Relay drew it. */
import type { Actions } from "../../demo/run";
import { press } from "../../motion/press";
import type { MotionTools } from "../../motion/tools";

/** How long the whole drawing takes, in seconds. */
const PRINT_SECONDS = 1.2;

/** Solid black parts. Their fill has no outline to draw, so it would show before its turn. */
const DARK_FACES = '[data-node][data-palette="fixed"] .face';

/** How far apart the first and last dark parts start, in the shared entrance's own seconds. */
const DARK_SPREAD = 0.55;

function printingOf(tools: MotionTools, drawing: SVGSVGElement): gsap.core.Timeline {
  const printing = press(tools, drawing, "top");
  const sheet = drawing.getBoundingClientRect();
  for (const face of drawing.querySelectorAll(DARK_FACES)) {
    const depth = (face.getBoundingClientRect().top - sheet.top) / sheet.height;
    printing.from(face, { opacity: 0, duration: 0.4, ease: "power2.in" }, depth * DARK_SPREAD);
  }
  return printing.timeScale(printing.duration() / PRINT_SECONDS);
}

/**
 * Prints `drawing` as one stretch of a demo. It starts blank as soon as this is called.
 *
 * @throws {Error} When the demo ends first. The drawing is complete then too.
 */
export async function print(
  { perform }: Actions,
  tools: MotionTools,
  drawing: SVGSVGElement,
): Promise<void> {
  const printing = printingOf(tools, drawing);
  try {
    await perform((finished) => {
      printing.eventCallback("onComplete", finished).play();
      return {
        hold: () => printing.pause(),
        resume: () => printing.resume(),
        cancel: () => printing.pause(),
      };
    });
  } finally {
    // The entrance's inline opacity would win over the highlight's.
    printing.revert();
  }
}
