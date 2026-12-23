/** Compiles a Markdown example into the figures a section shows. Runs only at build time. */
import { prepareDocument } from "relay-diagrams/publish";
import { compileError, misfitError, problemOf } from "./problem";
import { type StepTimes, timesOf } from "./times";

export type PublishedDiagram = {
  /** The figures, as Relay publishes them. */
  html: string;
  /** When each step starts and settles, for the scripts that play the diagram. */
  times: StepTimes;
};

/**
 * Publishes the first diagram in `markdown`.
 *
 * @param id Unique on the page: figures sharing one would share element ids.
 * @param width The column the wide drawing is composed for, in pixels.
 * @param mustFit Refuses a drawing that had to turn or would scroll in that column.
 * @throws {Error} When the example doesn't compile or fit, with Relay's own diagnostic.
 */
export async function publish(
  markdown: string,
  { id, width, mustFit = false }: { id: string; width?: number; mustFit?: boolean },
): Promise<PublishedDiagram> {
  const result = await prepareDocument(markdown, {
    instanceId: id,
    theme: "auto",
    strict: true,
    width,
  });
  if (!result.ok) throw compileError(`The "${id}" diagram`, result.diagnostics.map(problemOf)[0]);
  const misfit =
    mustFit && result.value.diagnostics.find(({ code }) => code === "W_FOLD" || code === "W_WIDE");
  if (misfit) throw misfitError(`The "${id}" diagram`, problemOf(misfit));
  const root = result.value.roots[0];
  if (!root) throw new Error(`The "${id}" example has no Relay diagram in it.`);
  const times: StepTimes = {};
  for (const { scene } of root.views) times[scene.path] = timesOf(scene);
  return { html: root.html, times };
}
