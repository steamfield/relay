/** The demonstration: the pointer changes the colors of the docs site's diagram, then the places go by. */
import type { Pointer } from "../../demo/pointer";
import type { Actions } from "../../demo/run";
import { hosts } from "./hosts-list";
import { paletteButton, sitePalette } from "./palettes";

/** Seconds to look at each place before the next one shows. */
const LOOK = 1.8;

/** Seconds to look at the diagram in one palette. */
const LOOK_AT_COLORS = 1.3;

/** The palettes the pointer presses. It ends on the site's own, as the page was published. */
const PRESSED = ["sand", sitePalette.id] as const;

type Session = {
  site: HTMLElement;
  pointer: Pointer;
  goTo: (id: string) => void;
};

/** Recolors the diagram, goes through the other places and ends on the docs site. */
export async function playSession(
  { wait, animate }: Actions,
  { site, pointer, goTo }: Session,
): Promise<void> {
  await wait(0.8);
  for (const id of PRESSED) {
    const { button, pick } = paletteButton(site, id);
    await animate(pointer.press(button));
    pick();
    await wait(LOOK_AT_COLORS);
  }
  pointer.hide();
  const [first, ...others] = hosts.map(({ id }) => id);
  for (const id of others) {
    goTo(id);
    await wait(LOOK);
  }
  if (first) goTo(first);
}
