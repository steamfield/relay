/** The demonstration: the pointer picks a kind, goes to a line in its file, and the line is changed. */
import type { Pointer } from "../../demo/pointer";
import type { Actions } from "../../demo/run";
import type { MotionTools } from "../../motion/tools";
import type { Board } from "./board";
import { draftOf, type Kind, strokesIn } from "./kinds";

/** Seconds a key takes. An edit is short, so it is typed at a person's speed. */
const KEY = 0.055;

type Session = {
  board: Board;
  pointer: Pointer;
  /** Picks a kind the way its tab does. Returns its entrance. */
  pick: (kind: Kind) => gsap.core.Timeline | undefined;
  /** Called as an edit starts and once its drawing is up, so one that is interrupted can be finished. */
  onEdit: (kind: Kind | undefined) => void;
};

/** Types a kind's edit, as an animation the demo can hold. */
function typing({ gsap }: MotionTools, { editor }: Board, kind: Kind): gsap.core.Tween {
  const strokes = kind.edit ? strokesIn(kind.edit) : 0;
  const typed = { strokes: 0 };
  return gsap.to(typed, {
    strokes,
    duration: strokes * KEY,
    ease: "none",
    paused: true,
    onUpdate: () => editor.show(draftOf(kind, Math.round(typed.strokes)), { typing: true }),
  });
}

/** Goes through the kinds that have an edit, and stays on the last one. */
export async function playSession(
  { wait, animate }: Actions,
  tools: MotionTools,
  kinds: readonly Kind[],
  { board, pointer, pick, onEdit }: Session,
): Promise<void> {
  for (const [index, kind] of kinds.entries()) {
    if (index > 0) await animate(pointer.press(board.tabOf(kind)));
    const entrance = pick(kind);
    if (entrance) await animate(entrance);
    await wait(0.5);
    await animate(pointer.press(board.editor.row(kind.edit?.line ?? "")));
    onEdit(kind);
    // It would cover what is typed.
    pointer.hide();
    await animate(typing(tools, board, kind));
    await wait(0.2);
    const movement = board.edit(kind);
    onEdit(undefined);
    if (movement) await animate(movement);
    await wait(1.3);
  }
}
