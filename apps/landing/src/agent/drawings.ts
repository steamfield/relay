/** Which drawing belongs to a moment of the session. It is read from the moment, so going back finds the earlier one. */
import type { DemoView } from "@steamfield/ui/sequencer";
import type { Session } from "./session";

/** Names the drawing of the file before the agent. The others are named after the step that made them. */
export const BEFORE = "before";

/** Lists the files that have a drawing, by the drawing's name, in the order the session shows them. */
export function drawnFiles({ before, files }: Session): [name: string, markdown: string][] {
  const edited = [...files].filter(([, { draws }]) => draws);
  return [
    [BEFORE, before],
    ...edited.map(([step, { markdown }]) => [String(step), markdown] as [string, string]),
  ];
}

/** Names the drawing after the last finished edit that Relay could draw. */
export function drawingAt({ files }: Session, { entries }: Pick<DemoView, "entries">): string {
  const last = entries.findLast(({ index, phase }) => phase === "done" && files.get(index)?.draws);
  return last ? String(last.index) : BEFORE;
}
