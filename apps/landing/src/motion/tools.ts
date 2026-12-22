/**
 * The page's one way into GSAP. It loads after the page, never for a reader who asked for reduced
 * motion, and undoes everything a section set up if they turn that on later.
 */
import type { gsap as Gsap } from "gsap";
import type { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import type { Flip } from "gsap/Flip";
import type { MotionPathPlugin } from "gsap/MotionPathPlugin";
import type { ScrollTrigger } from "gsap/ScrollTrigger";
import { startPageHeightRefresh } from "./page-height-refresh";
import { MOTION_OK_QUERY, prefersReducedMotion } from "./reduced";

export type MotionTools = {
  gsap: typeof Gsap;
  DrawSVGPlugin: typeof DrawSVGPlugin;
  Flip: typeof Flip;
  MotionPathPlugin: typeof MotionPathPlugin;
  ScrollTrigger: typeof ScrollTrigger;
};

let loading: Promise<MotionTools> | undefined;

async function load(): Promise<MotionTools> {
  const [{ gsap }, { DrawSVGPlugin }, { Flip }, { MotionPathPlugin }, { ScrollTrigger }] =
    await Promise.all([
      import("gsap"),
      import("gsap/DrawSVGPlugin"),
      import("gsap/Flip"),
      import("gsap/MotionPathPlugin"),
      import("gsap/ScrollTrigger"),
    ]);
  gsap.registerPlugin(DrawSVGPlugin, Flip, MotionPathPlugin, ScrollTrigger);
  const tools = { gsap, DrawSVGPlugin, Flip, MotionPathPlugin, ScrollTrigger };
  startPageHeightRefresh(tools);
  return tools;
}

/**
 * Runs `setup` with GSAP when motion is allowed. Its return value is called when motion is turned off.
 *
 * @param label Names the section in the error logged when GSAP fails to load.
 * @param still Called instead when nothing will move: reduced motion, or a failed load.
 */
export function withMotion(
  label: string,
  // biome-ignore lint/suspicious/noConfusingVoidType: a setup with nothing to undo returns nothing.
  setup: (tools: MotionTools) => void | (() => void),
  still: () => void = () => {},
): void {
  if (prefersReducedMotion()) {
    still();
    return;
  }
  loading ??= load();
  loading.then(
    (tools) => {
      tools.gsap.matchMedia().add(MOTION_OK_QUERY, () => setup(tools));
    },
    (error: unknown) => {
      console.error(`Motion failed to load, so ${label} shows its finished state.`, error);
      still();
    },
  );
}
