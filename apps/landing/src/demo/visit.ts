/** Opens a part the way a reader would: press it, watch its story, press Back. */
import type { MotionTools } from "../motion/tools";
import { createPointer } from "./pointer";
import type { StoryActions } from "./story";

export type Visit = {
  host: HTMLElement;
  /** The view the visit starts from and comes back to. */
  from: string;
  /** The view inside the part, and the stretch of its story to play. */
  into: string;
  first: string;
  last: string | "end";
  onOpen?: () => void;
  onReturn?: () => void;
};

/** @throws {Error} When the diagram has nothing to press, or no such view. */
export async function visit(
  { open, cueTo, playThrough, wait, animate }: StoryActions,
  tools: MotionTools,
  { host, from, into, first, last, onOpen, onReturn }: Visit,
): Promise<void> {
  const pointer = createPointer(tools, host);

  async function pressThenOpen(control: string, path: string) {
    const target = host.querySelector(control);
    if (!target) throw new Error(`Nothing on screen matches ${control}.`);
    await animate(pointer.press(target));
    open(path);
    pointer.hide();
  }

  try {
    await pressThenOpen(".relay-enter:not([hidden])", into);
    onOpen?.();
    await wait(0.4);
    cueTo(first);
    await playThrough(last);
    await wait(0.8);
    await pressThenOpen(".relay-path > button:not([hidden])", from);
    onReturn?.();
    await wait(0.4);
  } finally {
    // The reader may have taken over while the pointer was on its way.
    pointer.hide();
  }
}
