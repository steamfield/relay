/**
 * The session in the browser: the transcript, and the drawing that follows it. The build renders it
 * finished, which is also what a reader without scripts or with reduced motion has.
 */
import { AgentDemo } from "@steamfield/ui/react/agent-demo";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { type Autoplay, createAutoplay } from "./autoplay";
import { drawingAt } from "./drawings";
import { SessionControls } from "./SessionControls";
import { SessionDrawing } from "./SessionDrawing";
import { session } from "./session";
import { labels, timing, tools } from "./transcript";

type Props = {
  layout: "wide" | "stacked";
  /** The page's markup for the drawings. */
  children?: ReactNode;
};

/** Shows the finished session, then plays it once in view and gives the reader its controls. */
export function AgentSession({ layout, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const autoplay = useRef<Autoplay>(null);

  // Before the controls appear, which hand it the session to play.
  useLayoutEffect(() => {
    if (!box.current || autoplay.current) return;
    const taken = box.current.closest("[data-taken]") !== null;
    autoplay.current = createAutoplay(box.current, taken);
  }, []);

  return (
    <div ref={box}>
      <AgentDemo
        script={session.script}
        className={`agent-session agent-session-${layout}`}
        chrome={{ title: "Agent’s session", dots: false }}
        composer={false}
        autoStart={false}
        timing={timing}
        labels={labels}
        tools={tools}
        controls={(demo) => <SessionControls demo={demo} autoplay={autoplay} />}
        stage={(view) => <SessionDrawing name={drawingAt(session, view)}>{children}</SessionDrawing>}
      />
    </div>
  );
}
