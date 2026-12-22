/** Opens a part the way a reader would: press it, watch its story, press Back. */
import type { Pointer } from "./pointer";
import type { Actions } from "./run";

export type Visit = {
  host: HTMLElement;
  pointer: Pointer;
  /** The view the visit starts from and comes back to. */
  from: string;
  /** The view inside the part, and the stretch of its story to play. */
  into: string;
  first: string;
  last: string | "end";
  onOpen?: () => void;
  onReturn?: () => void;
};

export async function visit(actions: Actions, options: Visit): Promise<void> {
  const { host, pointer, from, into, first, last, onOpen, onReturn } = options;
  const { open, cueTo, playThrough, wait } = actions;

  async function pressThenOpen(control: string, path: string) {
    const target = host.querySelector(control);
    if (!target) throw new Error(`Nothing on screen matches ${control}.`);
    await actions.animate(pointer.press(target));
    open(path);
    pointer.hide();
  }

  await pressThenOpen(".relay-enter:not([hidden])", into);
  onOpen?.();
  await wait(0.9);
  cueTo(first);
  await playThrough(last);
  await wait(1.8);
  await pressThenOpen(".relay-path > button:not([hidden])", from);
  onReturn?.();
  await wait(1);
}
