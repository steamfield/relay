/** The agent's session: each edit is typed into the file, and then the drawing changes to match. */
import type { Actions, Beat } from "../../demo/run";
import type { MotionTools } from "../../motion/tools";
import type { Drawing } from "./compile";
import type { Editor } from "./editor";
import { draftAt, revisions } from "./revisions";
import type { Stage } from "./stage";

/** Typing speed, in characters a second: quick, but slow enough to see which lines arrive. */
const TYPING = 190;

type Session = {
  editor: Editor;
  stage: Stage;
  drawings: readonly Drawing[];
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

function playStory({ gsap }: MotionTools, stage: Stage, finished: () => void): Beat {
  const player = stage.player();
  if (!player) throw new Error("The finished file has no story to play.");
  const watch = () => {
    if (!player.snapshot().complete) return;
    gsap.ticker.remove(watch);
    finished();
  };
  gsap.ticker.add(watch);
  player.play();
  return {
    hold: () => player.pause(),
    resume: () => player.play(),
    // The story keeps going for the reader who took over, unless they pressed Pause.
    cancel: () => gsap.ticker.remove(watch),
  };
}

/** Goes back to a file with no diagram in it and a blank stage, where the session begins. */
export function openEmpty({ editor, stage, mark }: Omit<Session, "drawings">): void {
  mark(undefined);
  editor.show(draftAt(0, 0), { typing: true });
  stage.clear();
}

/** From the empty file, makes the three edits and plays the finished story once. */
export async function playSession(
  { wait, animate, perform }: Actions,
  tools: MotionTools,
  { editor, stage, drawings, mark }: Session,
): Promise<void> {
  await wait(0.5);
  for (const [index, { html }] of drawings.entries()) {
    mark(index);
    await animate(typing(tools, editor, index));
    await wait(0.3);
    await perform((finished) => {
      const movement = stage.show(html, { tools, fromStart: true });
      if (!movement) throw new Error("The new drawing never reached the screen.");
      return moveToEnd(movement, finished);
    });
    await wait(1.4);
  }
  await perform((finished) => playStory(tools, stage, finished));
}
