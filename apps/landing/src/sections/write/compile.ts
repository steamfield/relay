/**
 * Compiles the file into the drawing beside it. The build runs it on the three revisions. In the
 * browser it brings the whole compiler with it, so only the reader's first visit to the file loads it.
 */
import { prepareDocument } from "relay-diagrams/publish";

/** The column the drawing is composed for, in pixels. */
const WIDTH = 768;

export type Drawing = {
  html: string;
  /** When the picture can change size: as each step starts, and once it has settled. */
  moments: number[];
};

/** Why the file has no drawing, in Relay's words. */
export type Problem = { line?: number; message: string; repair: string };

export type Compiled = { ok: true; drawing: Drawing } | { ok: false; problem: Problem };

/**
 * Draws the first diagram in the file.
 *
 * @param id Unique on the page: figures sharing one would share element ids.
 */
export async function compile(markdown: string, id: string): Promise<Compiled> {
  const result = await prepareDocument(markdown, {
    instanceId: id,
    theme: "auto",
    plainFlowcharts: true,
    width: WIDTH,
  });
  const diagnostics = result.ok ? result.value.diagnostics : result.diagnostics;
  const error = diagnostics.find(({ severity }) => severity === "error");
  if (error) {
    const { message, repair, range } = error;
    return { ok: false, problem: { line: range?.line, message, repair } };
  }
  const root = result.ok ? result.value.roots[0] : undefined;
  if (!root) {
    const message = "There is no diagram in the file.";
    return { ok: false, problem: { message, repair: "Add a flowchart in a mermaid block." } };
  }
  const steps = root.views[0]?.scene.story?.steps ?? [];
  const moments = steps.flatMap(({ start, settleAt }) => [start + 1, settleAt]);
  return { ok: true, drawing: { html: root.html, moments } };
}
