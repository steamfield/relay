/**
 * Moves the page from one drawing to the other and back. The same timeline runs both ways, so a
 * change of mind partway turns the parts around where they are.
 */
import { watchWidth } from "../../dom/width";
import type { MotionTools } from "../../motion/tools";
import { redraw, type Scene } from "./redraw";

export type Drawing = "mermaid" | "relay";

export type Morph = {
  /** Goes to a drawing from wherever the parts are now. `onSettled` is dropped if they turn around. */
  moveTo: (drawing: Drawing, onSettled?: () => void) => void;
  /** Shows a drawing at once, for when the movement can't be seen. */
  jumpTo: (drawing: Drawing) => void;
  hold: () => void;
  resume: () => void;
  /** Ends any movement where it was going. */
  finish: () => void;
};

export type MorphOptions = {
  stage: HTMLElement;
  /** Finds the drawings to move. Which of Relay's two layouts shows depends on the width. */
  scene: () => Scene;
  /** The drawing on show when the first movement starts. */
  from: Drawing;
  /** Called with true while both drawings have to be visible. */
  onMoving: (moving: boolean) => void;
};

type Movement = { timeline: gsap.core.Timeline; context: gsap.Context };

/** Measures the drawings as they are now, and stands the parts partway between them. */
function build(tools: MotionTools, scene: Scene, progress: number, onEnd: () => void): Movement {
  const context = tools.gsap.context(() => {});
  const timeline: gsap.core.Timeline = context.add(() => redraw(tools, scene));
  // Silently, or starting from Relay's end would count as having arrived there.
  timeline.progress(progress, true);
  timeline.eventCallback("onComplete", onEnd).eventCallback("onReverseComplete", onEnd);
  return { timeline, context };
}

function head({ timeline }: Movement, destination: Drawing): void {
  if (destination === "relay") timeline.play();
  else timeline.reverse();
}

/** Prepares the movement. Nothing is measured until the first change of drawing. */
export function createMorph(
  tools: MotionTools,
  { stage, scene, from, onMoving }: MorphOptions,
): Morph {
  let movement: Movement | undefined;
  let destination = from;
  let settled: (() => void) | undefined;

  function finish() {
    movement?.context.revert();
    if (movement) onMoving(false);
    movement = undefined;
    const arrived = settled;
    settled = undefined;
    arrived?.();
  }

  watchWidth(stage, () => {
    if (!movement) return;
    const held = movement.timeline.paused();
    const progress = movement.timeline.progress();
    movement.context.revert();
    movement = build(tools, scene(), progress, finish);
    if (!held) head(movement, destination);
  });

  return {
    moveTo(drawing, onSettled) {
      settled = onSettled;
      if (!movement && drawing === destination) return finish();
      if (!movement) onMoving(true);
      movement ??= build(tools, scene(), destination === "relay" ? 1 : 0, finish);
      destination = drawing;
      head(movement, destination);
      // GSAP reports no end for a movement turned around before its first frame.
      if (movement.timeline.progress() === (drawing === "relay" ? 1 : 0)) finish();
    },
    jumpTo(drawing) {
      finish();
      destination = drawing;
    },
    hold: () => movement?.timeline.pause(),
    resume: () => movement && head(movement, destination),
    finish,
  };
}
