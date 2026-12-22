/**
 * The movement between the two drawings, as one timeline: Mermaid's at the start, Relay's at the end.
 *
 * Both drawings are on the page and take turns at being seen. Each of Mermaid's parts travels to the
 * place of Relay's while Relay's starts out standing where Mermaid's is, so the two cover each other
 * the whole way and the change from one to the other looks like one part being redrawn.
 */
import { isDashed } from "../../diagrams/drawing";
import { slip } from "../../motion/press";
import type { MotionTools } from "../../motion/tools";
import {
  boxOf,
  center,
  type Placement,
  type Pose,
  poseIn,
  scaleOf,
  stretch,
  wordsIn,
} from "./boxes";
import { mermaidLinks, type Part, pairParts, relayLinks } from "./parts";

/** The two drawings and the white sheet under Mermaid's. */
export type Scene = { sheet: HTMLElement; mermaid: SVGSVGElement; relay: SVGSVGElement };

/** Seconds from the start of the movement. */
const LINKS_LEAVE = { at: 0, duration: 0.22 };
const TRAVEL = { at: 0.14, duration: 0.8, ease: "power3.inOut" };
const APART = 0.035;
const CHANGE = { after: 0.36, duration: 0.08 };
const LINKS_DRAW = { at: 1, duration: 0.4 };
const NOTES = { at: 1.25, duration: 0.25 };
const DETAILS = { before: 0.12, duration: 0.25 };

const STILL_SIZE = { scaleX: 1, scaleY: 1, transformOrigin: "0 0" };

function restOf({ gsap }: MotionTools, shape: SVGGraphicsElement): Pose {
  const at = (axis: "x" | "y") => Number(gsap.getProperty(shape, axis));
  return { x: at("x"), y: at("y"), scaleX: 1, scaleY: 1 };
}

/** Keeps a line as thick as it is at rest while its shape is stretched. */
function holdStroke({ gsap }: MotionTools, shape: SVGGraphicsElement): void {
  const width = Number.parseFloat(getComputedStyle(shape).strokeWidth) * scaleOf(shape);
  gsap.set(shape, { vectorEffect: "non-scaling-stroke", strokeWidth: width });
}

/** Moves shapes between where they rest and where `place` puts them. */
function travel(
  tools: MotionTools,
  shapes: readonly SVGGraphicsElement[],
  place: Placement,
  way: "leave" | "arrive",
): gsap.core.Timeline {
  const timeline = tools.gsap.timeline({
    defaults: { duration: TRAVEL.duration, ease: TRAVEL.ease },
  });
  for (const shape of shapes) {
    const rest = { ...restOf(tools, shape), ...STILL_SIZE };
    const away = { ...poseIn(place(boxOf(shape)), shape, rest), transformOrigin: "0 0" };
    if (way === "leave") timeline.fromTo(shape, rest, away, 0);
    else timeline.fromTo(shape, away, rest, 0);
  }
  return timeline;
}

function redrawPart(tools: MotionTools, { mermaid, relay }: Part): gsap.core.Timeline {
  const from = boxOf(mermaid.shape);
  const to = boxOf(relay.outline);
  const oldWords = wordsIn(mermaid.words);
  const newWords = boxOf(relay.name);
  const timeline = tools.gsap.timeline();
  // Before anything moves: a stretched shape no longer says how thick its line rests.
  for (const shape of [mermaid.shape, ...relay.shapes]) holdStroke(tools, shape);
  timeline.add(
    [
      travel(tools, [mermaid.shape], stretch(from, to), "leave"),
      travel(tools, [mermaid.label], center(oldWords, newWords), "leave"),
      travel(tools, relay.shapes, stretch(to, from), "arrive"),
      travel(tools, [relay.name], center(newWords, oldWords), "arrive"),
    ],
    0,
  );
  timeline
    .from(relay.whole, { opacity: 0, duration: CHANGE.duration, ease: "none" }, CHANGE.after)
    .set(mermaid.whole, { opacity: 0 }, CHANGE.after + CHANGE.duration)
    .from(
      relay.details,
      { opacity: 0, duration: DETAILS.duration, stagger: 0.02 },
      TRAVEL.duration - DETAILS.before,
    );
  if (relay.plate) timeline.add(slip(tools, relay.plate), TRAVEL.duration);
  return timeline;
}

/** Draws Relay's links once the parts they join have landed. */
function drawLinks({ gsap }: MotionTools, relay: SVGSVGElement): gsap.core.Timeline {
  const { lines, notes } = relayLinks(relay);
  const timeline = gsap.timeline();
  for (const line of lines) {
    const start = isDashed(line) ? { opacity: 0 } : { drawSVG: "0% 0%" };
    timeline.from(line, { ...start, duration: LINKS_DRAW.duration, ease: "power2.inOut" }, 0);
  }
  return timeline.from(
    notes,
    { opacity: 0, duration: NOTES.duration, stagger: 0.015 },
    NOTES.at - LINKS_DRAW.at,
  );
}

/**
 * Measures both drawings as they are now and builds the movement, paused at Mermaid's. Run it inside
 * a GSAP context and revert that at either end, which leaves both drawings as they were published.
 */
export function redraw(tools: MotionTools, { sheet, mermaid, relay }: Scene): gsap.core.Timeline {
  const timeline = tools.gsap.timeline({ paused: true });
  timeline.to(
    mermaidLinks(mermaid),
    { opacity: 0, duration: LINKS_LEAVE.duration },
    LINKS_LEAVE.at,
  );
  pairParts(mermaid, relay).forEach((part, index) => {
    timeline.add(redrawPart(tools, part), TRAVEL.at + index * APART);
  });
  timeline.to(sheet, { opacity: 0, duration: 0.4 }, TRAVEL.at + CHANGE.after);
  timeline.add(drawLinks(tools, relay), LINKS_DRAW.at);
  return timeline;
}
