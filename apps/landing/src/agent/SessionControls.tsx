/** The buttons over the transcript: one for each request, and play, pause or watch again. */
import type { UseAgentDemoResult } from "@steamfield/ui/react/agent-demo";
import { type RefObject, useEffect } from "react";
import type { Autoplay } from "./autoplay";

type Props = { demo: UseAgentDemoResult; autoplay: RefObject<Autoplay | null> };

const BUTTON =
  "border-relay-stroke bg-relay-paper text-relay-ink hover:text-relay-action rounded-part h-11 min-w-11 cursor-pointer border px-3 text-label font-semibold transition-colors aria-[current=step]:plate-action/4";

function playLabel({ complete, started, paused }: UseAgentDemoResult): string {
  if (complete) return "Watch again";
  return started && !paused ? "Pause" : "Play";
}

/** Shown only where the session can play. A press ends the autoplay and does what it says. */
export function SessionControls({ demo, autoplay }: Props) {
  const { controls, complete, timeline, turn } = demo;

  useEffect(() => autoplay.current?.enable(controls), [autoplay, controls]);
  useEffect(() => {
    if (complete) autoplay.current?.end();
  }, [autoplay, complete]);

  function press(act: () => void) {
    autoplay.current?.end();
    act();
  }

  return (
    <div data-demo-control className="flex items-center gap-2">
      {timeline.turnStarts.map((start, index) => (
        <button
          key={start}
          type="button"
          aria-current={turn === index ? "step" : undefined}
          className={BUTTON}
          onClick={() =>
            press(() => {
              controls.seek(start);
              controls.play();
            })
          }
        >
          <span className="@max-[21rem]:sr-only">Request </span>
          {index + 1}
        </button>
      ))}
      <button
        type="button"
        className={`${BUTTON} ml-1.5`}
        onClick={() => press(complete ? controls.replay : controls.toggle)}
      >
        {playLabel(demo)}
      </button>
    </div>
  );
}
