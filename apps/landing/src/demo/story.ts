/** What a script can do to a mounted diagram: open a view, and play its story to a step. */
import type { MotionTools } from "../motion/tools";
import type { MountedDiagram } from "./mount";
import type { Actions } from "./run";
import { stepTime } from "./times";

export type StoryActions = Actions & {
  /**
   * Shows a view, without focus or scrolling.
   * @throws {Error} When the diagram has no such view.
   */
  open: (path: string) => void;
  /** Puts the open view at the start of a step. */
  cueTo: (step: string) => void;
  /** Plays the open view until a step has settled, or to its end. */
  playThrough: (step: string | "end") => Promise<void>;
};

export function storyActions(
  actions: Actions,
  { explorer, times }: MountedDiagram,
  { gsap }: MotionTools,
): StoryActions {
  return {
    ...actions,
    open(path) {
      const opened = explorer.open(path);
      if (!opened.ok) throw new Error(opened.diagnostics[0]?.message ?? `"${path}" didn't open.`);
    },
    cueTo: (step) => explorer.player()?.seek(stepTime(times, explorer.current(), step).start),
    playThrough: (step) =>
      actions.perform((finished) => {
        const player = explorer.player();
        if (!player) throw new Error(`The view "${explorer.current()}" has no story to play.`);
        const until =
          step === "end" ? Infinity : stepTime(times, explorer.current(), step).settleAt;
        const watch = () => {
          const { time, complete } = player.snapshot();
          if (!complete && time < until) return;
          gsap.ticker.remove(watch);
          if (!complete) player.pause();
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
      }),
  };
}
