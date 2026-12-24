/** What a script can do to a mounted diagram: open a view, and play its story to a step. */

import type { Explorer } from "@steamfield/relay/explorer";
import { type StepTime, stepTime } from "../diagrams/times";
import { find } from "../dom/find";
import type { MotionTools } from "../motion/tools";
import type { MountedDiagram } from "./mount";
import type { Actions, Beat } from "./run";

/** How long a demo rests on a finished step, in milliseconds. A reader's own playback rests longer. */
const REST = 900;

/** The name of the open view, over the drawing. It takes focus but not Tab. */
const VIEW_TITLE = "nav [role=heading]";

type Player = NonNullable<ReturnType<Explorer["player"]>>;

export type StoryActions = Actions & {
  /**
   * Shows a view, without focus or scrolling.
   * @throws {Error} When the diagram has no such view.
   */
  open: (path: string) => void;
  /**
   * Puts the open view at the start of a step.
   * @throws {Error} When the open view has no such step.
   */
  cueTo: (step: string) => void;
  /**
   * Puts the open view where a step has settled, with its rest still to come.
   * @throws {Error} When the open view has no such step.
   */
  settleAt: (step: string) => void;
  /**
   * Plays the open view until a step has settled, or to its end. The story runs on into that step's
   * rest, so a script that waits longer than the rest sees the next step start.
   *
   * @throws {Error} When the open view has no story, or no such step.
   */
  playThrough: (step: string | "end") => Promise<void>;
};

/**
 * Plays a story until `until` and leaves it playing there, resting on each finished step for less time than a reader would get.
 *
 * @param until A time in the story, in milliseconds. `Infinity` is its end.
 */
export function playStory(
  { gsap }: MotionTools,
  player: Player,
  steps: readonly StepTime[],
  until: number,
  finished: () => void,
): Beat {
  const watch = () => {
    const { time, complete } = player.snapshot();
    if (complete || time >= until) {
      gsap.ticker.remove(watch);
      finished();
      return;
    }
    const step = steps.findLast(({ start }) => start <= time);
    if (!step || time < step.settleAt + REST) return;
    player.seek(step.end);
    // At the end of the story, playing on would start it again.
    if (!player.snapshot().complete) player.play();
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

/**
 * Adds what only a mounted diagram can do to a script's actions.
 *
 * A step or view the diagram doesn't have throws, which ends the script on its finished state.
 */
export function storyActions(
  actions: Actions,
  { root, explorer, times }: MountedDiagram,
  tools: MotionTools,
): StoryActions {
  /** The story still running under whatever the script does next. */
  let running: Player | null = null;

  /** Plays an animation while the story runs on, and holds both together. */
  const animate: Actions["animate"] = (animation) =>
    actions.perform((finished) => {
      animation.eventCallback("onComplete", finished).play();
      return {
        hold() {
          animation.pause();
          running?.pause();
        },
        resume() {
          animation.resume();
          running?.play();
        },
        cancel: () => animation.kill(),
      };
    });

  return {
    ...actions,
    animate,
    wait: (seconds) => animate(tools.gsap.delayedCall(seconds, () => {}).pause()),
    open(path) {
      running = null;
      const focused = root.contains(document.activeElement);
      const opened = explorer.open(path);
      if (!opened.ok) throw new Error(opened.diagnostics[0]?.message ?? `"${path}" didn't open.`);
      // The control the reader was on went away with the view that closed. Relay moves focus to the
      // new view's title when a reader opens one. Focus on a control would cut the camera short.
      if (focused && !root.contains(document.activeElement))
        find(root, VIEW_TITLE).focus({ preventScroll: true });
    },
    cueTo: (step) => explorer.player()?.seek(stepTime(times, explorer.current(), step).start),
    settleAt: (step) => explorer.player()?.seek(stepTime(times, explorer.current(), step).settleAt),
    playThrough: (step) =>
      actions.perform((finished) => {
        const view = explorer.current();
        const player = explorer.player();
        if (!player) throw new Error(`The view "${view}" has no story to play.`);
        const until = step === "end" ? Infinity : stepTime(times, view, step).settleAt;
        return playStory(tools, player, times[view] ?? [], until, () => {
          running = player.snapshot().complete ? null : player;
          finished();
        });
      }),
  };
}
