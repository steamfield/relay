/** Shows Mermaid's drawing, then turns it into Relay's once by itself. */
import { createDemo, type Demo } from "../../demo/run";
import { prefersReducedMotion } from "../../motion/reduced";
import { type MotionTools, withMotion } from "../../motion/tools";
import { createMorph, type Morph } from "./morph";
import { requireIn } from "./parts";
import type { Scene } from "./redraw";
import { createSwitch } from "./switch";

/** Seconds to look at Mermaid's drawing before it changes. */
const FIRST_LOOK = 1.5;

function findScene(stage: HTMLElement): Scene {
  const layouts = [...stage.querySelectorAll<SVGSVGElement>("[data-layout]")];
  const relay = layouts.find((layout) => layout.getClientRects().length > 0);
  if (!relay) throw new Error("Neither of Relay's layouts is showing.");
  return {
    sheet: requireIn(stage, "[data-sheet]"),
    mermaid: requireIn(stage, "[data-drawn-by=mermaid] svg"),
    relay,
  };
}

/**
 * Starts the section on the page.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startCompare(): void {
  const section = requireIn<HTMLElement>(document, "[data-compare]");
  const stage = requireIn<HTMLElement>(section, "[data-stage]");
  const drawings = createSwitch(section);
  let morph: Morph | undefined;

  const demo: Demo = createDemo({
    label: "Mermaid and Relay",
    host: requireIn(section, "[data-compare-demo]"),
    async script({ wait, perform }) {
      await wait(FIRST_LOOK);
      await perform((finished) => {
        drawings.show("relay", finished);
        const resume = () => morph?.resume();
        // The parts can't stop halfway, so they finish the trip unless the reader turns them back.
        return { hold: () => morph?.hold(), resume, cancel: resume };
      });
    },
    finish: () => drawings.show("relay"),
  });

  function setUp(tools: MotionTools) {
    const scene = () => findScene(stage);
    const onMoving = (moving: boolean) => section.toggleAttribute("data-moving", moving);
    morph = createMorph(tools, { stage, scene, from: drawings.shown(), onMoving });
    drawings.moveWith(morph);
    const disable = demo.enable(tools);
    return () => {
      morph?.finish();
      drawings.moveWith(undefined);
      disable();
    };
  }

  drawings.show(prefersReducedMotion() ? "relay" : "mermaid");
  withMotion("the comparison", setUp, () => {
    // A reader who chose a drawing before the animations failed to load keeps it.
    if (demo.status() === "waiting") drawings.show("relay");
  });
}
