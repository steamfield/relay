/**
 * Compiles the file into the drawing beside it. The build runs it on the three revisions. In the
 * browser it brings the whole compiler with it, so only the reader's first visit to the file loads it.
 */
import { prepareDocument } from "@steamfield/relay/publish";
import type { StoryDrawing } from "../../../demo/reserve";
import { type Problem, problemOf } from "../../../diagrams/problem";
import { timesOf } from "../../../diagrams/times";

/** The column the drawing is composed for, in pixels. */
const WIDTH = 768;

export type Compiled = { ok: true; drawing: StoryDrawing } | { ok: false; problem: Problem };

/**
 * Draws the first diagram in the file.
 *
 * @param id Unique on the page: figures sharing one would share element ids.
 */
export async function compile(markdown: string, id: string): Promise<Compiled> {
  const result = await prepareDocument(markdown, {
    instanceId: id,
    theme: "auto",
    plain: true,
    width: WIDTH,
  });
  const diagnostics = result.ok ? result.value.diagnostics : result.diagnostics;
  const root = result.ok ? result.value.roots[0] : undefined;
  // A plain diagram Relay can't read is only a warning, because the page keeps Mermaid's drawing.
  const problem =
    diagnostics.find(({ severity }) => severity === "error") ?? (root ? undefined : diagnostics[0]);
  if (problem) return { ok: false, problem: problemOf(problem) };
  if (!root) {
    const message = "There is no diagram in the file.";
    return {
      ok: false,
      problem: { message, repair: "Add a flowchart or a sequence diagram in a mermaid block." },
    };
  }
  const view = root.views[0];
  return { ok: true, drawing: { html: root.html, steps: view ? timesOf(view.scene) : [] } };
}
