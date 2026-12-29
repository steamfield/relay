/**
 * Plays the session once by itself: while enough of it or of its transcript is in view, and no other demo
 * on the page has the turn. It ends with the session or with the reader's first press or key, and doesn't start again.
 */
import { watchReaderInput } from "../demo/reader-input";
import { settleTurns, takeTurns } from "../demo/turns";
import { type Stage, watchStage } from "../demo/visibility";
import { find } from "../dom/find";

/** What it plays. */
export type Playback = { play: () => void; pause: () => void };

export type Autoplay = {
  /** Lets it play. Returns the function that ends it, for when motion is turned off. */
  enable: (playback: Playback) => () => void;
  /** Leaves playing to the reader from here on, as it is now. */
  end: () => void;
};

/**
 * Watches `host`, for the life of the page.
 *
 * @param taken The reader has used the demo already, so it never plays by itself.
 */
export function createAutoplay(host: HTMLElement, taken: boolean): Autoplay {
  let playback: Playback | undefined;
  let over = taken;
  let held = true;
  /** On a phone the drawing is under the transcript, and both together are taller than the screen. */
  const transcript = find(host, '[data-part="window"]');
  // On the landing page the first edit adds a player below the drawing. Don't let
  // autoplay push the next section away once the reader has passed the transcript.
  const watched = host.closest("[data-write]") ? [transcript] : [host, transcript];
  const stages = new Map<HTMLElement, Stage>();
  const inView = () =>
    [...stages.values()].some(({ ready, offscreen, hidden }) => ready && !offscreen && !hidden);

  function end() {
    if (over) return;
    over = true;
    settleTurns();
  }

  takeTurns({
    host,
    wants: () => playback !== undefined && !over && inView(),
    hold(next) {
      if (over || next === held) return;
      held = next;
      if (held) playback?.pause();
      else playback?.play();
    },
  });
  for (const part of watched)
    watchStage(part, (stage) => {
      stages.set(part, stage);
      settleTurns();
    });
  watchReaderInput(host, () => {
    if (over) return;
    playback?.pause();
    end();
  });
  return {
    enable(next) {
      playback = next;
      settleTurns();
      return end;
    },
    end,
  };
}
