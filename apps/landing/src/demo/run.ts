/**
 * Plays one section's demonstration by itself: a short script over the real diagram.
 *
 * A script holds while it is offscreen, in a background tab, or while another demo has the turn.
 * The reader's first press or key ends it where it is, and the press goes on to the diagram.
 */
import type { Explorer } from "relay-diagrams/explorer";
import type { MotionTools } from "../motion/tools";
import { watchReaderInput } from "./reader-input";
import { type Stage, watchStage } from "./stage";
import { type StepTimes, stepTime } from "./times";
import { settleTurns, takeTurns } from "./turns";

/** `waiting` to be seen, `playing`, or `done`: finished, or stopped by the reader. */
export type DemoStatus = "waiting" | "playing" | "done";

/** What a script can do. Every promise rejects with `Stopped` when the demo ends early. */
export type Actions = {
  /** Shows a view, without focus or scrolling. */
  open: (path: string) => void;
  /** Puts the open view at the start of a step. */
  cueTo: (step: string) => void;
  /** Plays the open view until a step has settled, or to its end. */
  playThrough: (step: string | "end") => Promise<void>;
  wait: (seconds: number) => Promise<void>;
  /** Plays a GSAP animation to its end. */
  animate: (animation: gsap.core.Animation) => Promise<void>;
};

export type DemoOptions = {
  /** Names the demo in a logged error. */
  label: string;
  host: HTMLElement;
  explorer: Explorer;
  times: StepTimes;
  tools: MotionTools;
  script: (actions: Actions) => Promise<void>;
  /** Puts the diagram in its finished state, after a failed script or when motion is turned off. */
  finish: () => void;
  onStatus?: (status: DemoStatus) => void;
};

export type Demo = {
  replay: () => void;
  /** Ends the script and leaves the diagram as it is. */
  stop: () => void;
  /** Ends the script, finishes the diagram and stops watching the page. */
  destroy: () => void;
};

class Stopped extends Error {}

type Beat = { hold: () => void; resume: () => void; cancel: () => void };

export function createDemo(options: DemoOptions): Demo {
  const { label, host, explorer, times, tools, script, finish, onStatus } = options;
  let status: DemoStatus = "waiting";
  let stage: Stage = { ready: false, offscreen: true, hidden: false };
  let held = true;
  let beat: Beat | undefined;
  let run = 0;

  function setStatus(next: DemoStatus) {
    status = next;
    host.dataset.demo = next;
    onStatus?.(next);
  }

  /** Runs one cancellable stretch of the script, held whenever the demo is. */
  function perform(start: (finished: () => void) => Beat): Promise<void> {
    return new Promise((resolve, reject) => {
      const started = start(() => {
        beat = undefined;
        resolve();
      });
      beat = {
        ...started,
        cancel() {
          started.cancel();
          reject(new Stopped());
        },
      };
      if (held) beat.hold();
    });
  }

  const animate = (animation: gsap.core.Animation) =>
    perform((finished) => {
      animation.eventCallback("onComplete", finished);
      animation.play();
      return {
        hold: () => animation.pause(),
        resume: () => animation.resume(),
        cancel: () => animation.kill(),
      };
    });

  const playThrough = (step: string) =>
    perform((finished) => {
      const player = explorer.player();
      if (!player) throw new Error(`The view "${explorer.current()}" has no story to play.`);
      const until = step === "end" ? Infinity : stepTime(times, explorer.current(), step).settleAt;
      const watch = () => {
        const { time, complete } = player.snapshot();
        if (!complete && time < until) return;
        tools.gsap.ticker.remove(watch);
        if (!complete) player.pause();
        finished();
      };
      tools.gsap.ticker.add(watch);
      player.play();
      return {
        hold: () => player.pause(),
        resume: () => player.play(),
        // The story keeps going for the reader who took over, unless they pressed Pause.
        cancel: () => tools.gsap.ticker.remove(watch),
      };
    });

  const actions: Actions = {
    open: (path) => explorer.open(path),
    cueTo: (step) => explorer.player()?.seek(stepTime(times, explorer.current(), step).start),
    playThrough,
    wait: (seconds) => animate(tools.gsap.delayedCall(seconds, () => {}).pause()),
    animate,
  };

  function start() {
    const current = ++run;
    setStatus("playing");
    script(actions).then(
      () => {
        if (current === run) end();
      },
      (error: unknown) => {
        if (error instanceof Stopped) return;
        console.error(`The ${label} demo stopped early, so it shows its finished state.`, error);
        if (current !== run) return;
        finish();
        end();
      },
    );
  }

  function end() {
    run++;
    const interrupted = beat;
    beat = undefined;
    interrupted?.cancel();
    setStatus("done");
    settleTurns();
  }

  const leaveTurns = takeTurns({
    host,
    wants: () => status !== "done" && stage.ready && !stage.offscreen && !stage.hidden,
    hold(next) {
      if (next !== held) {
        held = next;
        if (held) beat?.hold();
        else beat?.resume();
      }
      if (!held && status === "waiting") start();
    },
  });
  const stopWatching = watchStage(host, (next) => {
    stage = next;
    settleTurns();
  });
  const stopInput = watchReaderInput(host, () => {
    if (status !== "done") end();
  });
  setStatus("waiting");

  return {
    replay() {
      if (status !== "done") end();
      setStatus("waiting");
      settleTurns();
    },
    stop() {
      if (status !== "done") end();
    },
    destroy() {
      const unfinished = status !== "done";
      stopWatching();
      stopInput();
      end();
      leaveTurns();
      if (unfinished) finish();
    },
  };
}
