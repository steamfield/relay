/** The agent's session: each edit is typed into the file, and then the drawing changes to match. */

import type { StoryDrawing } from "../../demo/reserve";
import type { Actions, Beat } from "../../demo/run";
import { playStory } from "../../demo/story";
import type { DrawingView } from "../../live/drawing-view";
import type { Editor } from "../../live/editor";
import type { MotionTools } from "../../motion/tools";
import { draftAt, revisions } from "./revisions";

/** Typing speed, in characters a second: quick, but slow enough to see which lines arrive. */
const TYPING = 320;

type Session = {
  editor: Editor;
  view: DrawingView;
  drawings: readonly StoryDrawing[];
  /** Marks the edit being made. None is before the first one. */
  mark: (index: number | undefined) => void;
};

/** Types one edit, as an animation the demo can hold. */
function typing({ gsap }: MotionTools, editor: Editor, index: number): gsap.core.Tween {
  const length = revisions[index]?.lines.join("\n").length ?? 0;
  const typed = { characters: 0 };
  return gsap.to(typed, {
    characters: length,
    duration: length / TYPING,
    ease: "none",
    paused: true,
    onUpdate: () => editor.show(draftAt(index, Math.round(typed.characters)), { typing: true }),
  });
}

/** Plays a movement, and puts everything in its place if the reader takes over partway. */
function moveToEnd(movement: gsap.core.Timeline, finished: () => void): Beat {
  movement.eventCallback("onComplete", finished).play();
  return {
    hold: () => movement.pause(),
    resume: () => movement.resume(),
    cancel: () => movement.eventCallback("onComplete", null).progress(1),
  };
}

/** Goes back to a file with no diagram in it and no drawing, where the session begins. */
export function openEmpty({ editor, view, mark }: Omit<Session, "drawings">): void {
  mark(undefined);
  editor.show(draftAt(0, 0), { typing: true });
  view.clear();
}

/** From the empty file, makes the three edits and plays the finished story once. */
export async function playSession(
  { wait, animate, perform }: Actions,
  tools: MotionTools,
  { editor, view, drawings, mark }: Session,
): Promise<void> {
  await wait(0.5);
  for (const [index, { html }] of drawings.entries()) {
    mark(index);
    await animate(typing(tools, editor, index));
    await wait(0.3);
    await perform((finished) => {
      const movement = view.show(html, { tools, fromStart: true });
      if (!movement) throw new Error("The new drawing never reached the screen.");
      return moveToEnd(movement, finished);
    });
    await wait(0.9);
  }
  const player = view.player();
  if (!player) throw new Error("The finished file has no story to play.");
  await perform((finished) =>
    playStory(tools, player, drawings.at(-1)?.steps ?? [], Infinity, finished),
  );
}
