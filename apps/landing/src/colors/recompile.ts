/** Has Relay work out a reader's colors, one compile at a time, always ending with the newest. */
import type { Compiled } from "../live/compile";
import { draw } from "../live/live-compile";
import type { Colors } from "./palettes";

/** How long the compiler may take to load before the page says that it is, in milliseconds. */
const PATIENCE = 700;

export type Recompile = {
  /** Compiles these colors after `delay` milliseconds, unless newer ones come first. */
  request: (colors: Colors, delay: number) => void;
  /** Forgets what was asked for, and the answer that is still on its way. */
  cancel: () => void;
};

type Options = {
  /** The diagram's Markdown. */
  markdown: string;
  onResult: (result: Compiled, colors: Colors) => void;
  /** Called when an answer takes long enough to need an explanation. */
  onSlow: () => void;
};

/** Sets the compiler up. It loads with the first request. */
export function createRecompile({ markdown, onResult, onSlow }: Options): Recompile {
  let next: Colors | undefined;
  let running = false;
  let turn = 0;
  let pause: ReturnType<typeof setTimeout> | undefined;

  async function compileOne(colors: Colors) {
    const current = turn;
    const patience = setTimeout(() => (current === turn || next) && onSlow(), PATIENCE);
    const result = await draw(markdown, { id: "colors-live", label: "the colors guide", colors });
    clearTimeout(patience);
    if (current === turn) onResult(result, colors);
  }

  /** A color picker reports many colors a second. The ones in between are skipped, and the last never is. */
  async function run() {
    if (running) return;
    running = true;
    try {
      while (next) {
        const colors = next;
        next = undefined;
        await compileOne(colors);
      }
    } finally {
      running = false;
    }
  }

  function cancel() {
    turn++;
    next = undefined;
    clearTimeout(pause);
  }

  return {
    request(colors, delay) {
      clearTimeout(pause);
      pause = setTimeout(() => {
        next = colors;
        run();
      }, delay);
    },
    cancel,
  };
}
