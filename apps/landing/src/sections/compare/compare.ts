/** On wide screens the comparison plays once. The switch works at every width. */
import { createDemo, type Demo } from "../../demo/run";
import { visibleDrawing } from "../../diagrams/drawing";
import { find } from "../../dom/find";
import { type MotionTools, withMotion } from "../../motion/tools";
import { startFolding } from "./fold";
import { createMorph, type Morph } from "./morph";
import type { Scene } from "./redraw";
import { createSwitch } from "./switch";

/** Seconds to look at Mermaid's drawing before it changes. */
const FIRST_LOOK = 1.5;

function findScene(stage: HTMLElement): Scene {
  const relay = visibleDrawing(stage);
  if (!relay) throw new Error("Neither of Relay's layouts is showing.");
  return {
    sheet: find(stage, "[data-sheet]"),
    mermaid: find<SVGSVGElement>(stage, "[data-drawn-by=mermaid] svg"),
    relay,
  };
}

/**
 * Starts the section on the page.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startCompare(): void {
  const section = find(document, "[data-compare]");
  const stage = find(section, "[data-stage]");
  const drawings = createSwitch(section, startFolding(section));
  let morph: Morph | undefined;

  const demo: Demo = createDemo({
    label: "Mermaid and Relay",
    host: find(section, "[data-compare-demo]"),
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

  // Keep the first drawing the stylesheet chose. On a phone Mermaid would fill only
  // the top of the space Relay needs, so the switch alone starts the movement.
  if (getComputedStyle(find(stage, "[data-sheet]")).visibility === "visible") {
    drawings.show("mermaid");
  } else {
    drawings.show("relay");
    demo.stop();
  }
  withMotion("the comparison", setUp, () => {
    // A reader who chose a drawing before the animations failed to load keeps it.
    if (demo.status() === "waiting") drawings.show("relay");
  });
}
