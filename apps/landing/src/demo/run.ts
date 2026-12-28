/**
 * Plays one section's demonstration by itself, from a short script.
 *
 * A script holds while it is offscreen, in a background tab, or while another demo has the turn.
 * The reader's first press or key ends it where it is, and the press goes on to what was pressed.
 * That holds from the moment the demo is created, before GSAP has loaded.
 */
import { bringIntoView } from "../dom/in-view";
import type { MotionTools } from "../motion/tools";
import { watchReaderInput } from "./reader-input";
import { settleTurns, takeTurns } from "./turns";
import { type Stage, watchStage } from "./visibility";

/** `waiting` to be seen, `playing`, or `done`: finished, or stopped by the reader. */
export type DemoStatus = "waiting" | "playing" | "done";

/** One stretch of a script while it runs. */
export type Beat = { hold: () => void; resume: () => void; cancel: () => void };

/** What any script can do. Every promise rejects when the demo ends early, which ends the script. */
export type Actions = {
  wait: (seconds: number) => Promise<void>;
  /** Plays a GSAP animation to its end. */
  animate: (animation: gsap.core.Animation) => Promise<void>;
  /** Runs something else that can be held and cancelled. `start` calls `finished` when it is over. */
  perform: (start: (finished: () => void) => Beat) => Promise<void>;
};

export type DemoOptions = {
  /** Names the demo in a logged error. */
  label: string;
  host: HTMLElement;
  /** What has to be in view for the demo to play, when that isn't the whole host. */
  watch?: HTMLElement;
  script: (actions: Actions, tools: MotionTools) => Promise<void>;
  /** Shows the finished state, after a failed script or when motion is turned off partway. */
  finish: () => void;
  onStatus?: (status: DemoStatus) => void;
};

export type Demo = {
  status: () => DemoStatus;
  /** Lets the demo play. Returns the function that finishes it and holds it back again. */
  enable: (tools: MotionTools) => () => void;
  /** Plays the script again, scrolling to the demo when too little of it shows for it to play. */
  replay: () => void;
  /** Ends the script and leaves everything as it is. */
  stop: () => void;
};

class Stopped extends Error {}

/**
 * Sets a demo up. It plays once `enable` has given it GSAP and enough of it is in view. A script that
 * fails is logged, and the demo shows its finished state.
 */
export function createDemo({
  label,
  host,
  watch = host,
  script,
  finish,
  onStatus,
}: DemoOptions): Demo {
  let tools: MotionTools | undefined;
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

  const perform: Actions["perform"] = (start) =>
    new Promise((resolve, reject) => {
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

  const animate: Actions["animate"] = (animation) =>
    perform((finished) => {
      animation.eventCallback("onComplete", finished);
      animation.play();
      return {
        hold: () => animation.pause(),
        resume: () => animation.resume(),
        cancel: () => animation.kill(),
      };
    });

  function start(loaded: MotionTools) {
    const current = ++run;
    setStatus("playing");
    const wait = (seconds: number) => animate(loaded.gsap.delayedCall(seconds, () => {}).pause());
    script({ wait, animate, perform }, loaded).then(
      () => {
        if (current === run) end();
      },
      (error: unknown) => {
        if (error instanceof Stopped) return;
        console.error(`The ${label} demo stopped early, so it shows its finished state.`, error);
        if (current !== run) return;
        // What `finish` starts has to outlive what `end` stops.
        end();
        finish();
      },
    );
  }

  function end() {
    if (status === "done") return;
    run++;
    const interrupted = beat;
    beat = undefined;
    interrupted?.cancel();
    setStatus("done");
    settleTurns();
  }

  takeTurns({
    host: watch,
    wants: () =>
      tools !== undefined && status !== "done" && stage.ready && !stage.offscreen && !stage.hidden,
    hold(next) {
      if (next !== held) {
        held = next;
        if (held) beat?.hold();
        else beat?.resume();
      }
      if (!held && status === "waiting" && tools) start(tools);
    },
  });
  watchStage(watch, (next) => {
    stage = next;
    settleTurns();
  });
  watchReaderInput(host, end);
  setStatus("waiting");

  return {
    status: () => status,
    enable(loaded) {
      tools = loaded;
      settleTurns();
      return () => {
        tools = undefined;
        if (status === "done") return;
        end();
        finish();
      };
    },
    replay() {
      end();
      setStatus("waiting");
      settleTurns();
      bringIntoView(watch);
    },
    stop: end,
  };
}
