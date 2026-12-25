/**
 * Plays the session once by itself: while enough of it is in view, and no other demo on the page has the
 * turn. It ends with the session or with the reader's first press or key, and doesn't start again.
 */
import { watchReaderInput } from "../demo/reader-input";
import { settleTurns, takeTurns } from "../demo/turns";
import { type Stage, watchStage } from "../demo/visibility";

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
  let stage: Stage = { ready: false, offscreen: true, hidden: false };

  function end() {
    if (over) return;
    over = true;
    settleTurns();
  }

  takeTurns({
    host,
    wants: () =>
      playback !== undefined && !over && stage.ready && !stage.offscreen && !stage.hidden,
    hold(next) {
      if (over || next === held) return;
      held = next;
      if (held) playback?.pause();
      else playback?.play();
    },
  });
  watchStage(host, (next) => {
    stage = next;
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
