/** Compiles a Markdown example into the figures a section shows. Runs only at build time. */
import { type PublishOptions, prepareDocument } from "relay-diagrams/publish";
import { compileError, misfitError, paletteError, problemOf } from "./problem";
import { type StepTimes, timesOf } from "./times";

export type PublishedDiagram = {
  /** The figures, as Relay publishes them. */
  html: string;
  /** When each step starts and settles, for the scripts that play the diagram. */
  times: StepTimes;
};

export type DiagramOptions = Pick<PublishOptions, "colors" | "plain" | "width"> & {
  id: string;
  mustFit?: boolean;
};

/**
 * Publishes the first diagram in `markdown`.
 *
 * @param id Unique on the page: figures sharing one would share element ids.
 * @param width The column the wide drawing is composed for, in pixels.
 * @param mustFit Refuses a drawing that had to turn or would scroll in that column.
 * @param colors A site's own colors. They have to be easy to read, so a warning about them is an error.
 * @param plain Also draws a flowchart that has none of Relay's lines in it.
 * @throws {Error} When the example doesn't compile or fit, with Relay's own diagnostic.
 */
export async function publish(
  markdown: string,
  { id, width, colors, plain, mustFit = false }: DiagramOptions,
): Promise<PublishedDiagram> {
  const result = await prepareDocument(markdown, {
    instanceId: id,
    theme: "auto",
    strict: true,
    width,
    ...(colors && { colors }),
    ...(plain && { plain }),
  });
  if (!result.ok) throw compileError(`The "${id}" diagram`, result.diagnostics.map(problemOf)[0]);
  const misfit =
    mustFit && result.value.diagnostics.find(({ code }) => code === "W_FOLD" || code === "W_WIDE");
  if (misfit) throw misfitError(`The "${id}" diagram`, problemOf(misfit));
  const unreadable = result.value.diagnostics.find(
    ({ code }) => code === "W_CONTRAST" || code === "W_COLORS",
  );
  if (unreadable) throw paletteError(`The "${id}" diagram`, problemOf(unreadable));
  const root = result.value.roots[0];
  if (!root) throw new Error(`The "${id}" example has no Relay diagram in it.`);
  // Relay gives no advice about the shape of a flowchart that never asked for it.
  if (mustFit && root.views.some(({ fit }) => fit.kind !== "fits"))
    throw new Error(`The "${id}" diagram doesn't fit its column.`);
  const times: StepTimes = {};
  for (const { scene } of root.views) times[scene.path] = timesOf(scene);
  return { html: root.html, times };
}
