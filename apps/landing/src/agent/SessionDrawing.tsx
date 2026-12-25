/** Holds the published drawing, and the live one that takes its place. */
import { type ReactNode, useEffect, useRef } from "react";
import { createStage, type Stage } from "./stage";

type Props = {
  /** The name of the drawing to show. */
  name: string;
  /** The page's markup for the drawings. React leaves it alone, and the stage changes it. */
  children: ReactNode;
};

/** Shows the drawing called `name`, starting from the one the page was published with. */
export function SessionDrawing({ name, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(null);

  // The first drawing is the published one, and the effect below handles every later name.
  useEffect(() => {
    if (!box.current || stage.current) return;
    const taken = box.current.closest("[data-taken]") !== null;
    stage.current = createStage(box.current, name, taken);
  }, [name]);
  useEffect(() => stage.current?.show(name), [name]);

  return <div ref={box}>{children}</div>;
}
