/** The demonstration: the pointer tries Press on the docs site, then the places go by. */
import type { Pointer } from "../../demo/pointer";
import type { Actions } from "../../demo/run";
import { hosts } from "./hosts-list";
import type { startPalettes } from "./palettes";

/** Seconds to look at each place before the next one shows. */
const LOOK = 1.8;

type Session = {
  picker: ReturnType<typeof startPalettes>;
  pointer: Pointer;
  goTo: (id: string) => void;
};

/** Changes the theme, goes through the other places and ends on the docs site. */
export async function playSession(
  { wait, animate }: Actions,
  { picker, pointer, goTo }: Session,
): Promise<void> {
  await wait(0.8);
  for (const theme of ["press", "switchboard"]) {
    const target = picker.button(theme);
    await animate(pointer.press(target.closest("label") ?? target));
    const active = await (theme === "press"
      ? picker.pick({ theme, palette: "relay" })
      : picker.reset());
    if (!active) return;
    await wait(1.3);
  }
  pointer.hide();
  const [first, ...others] = hosts.map(({ id }) => id);
  for (const id of others) {
    goTo(id);
    await wait(LOOK);
  }
  if (first) goTo(first);
}
