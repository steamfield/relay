/** Compiles a Markdown example into the figures a section shows. Runs only at build time. */
import { prepareDocument } from "relay-diagrams/publish";
import type { StepTimes } from "../demo/times";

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
 * @throws {Error} When the example doesn't compile, with Relay's own diagnostic.
 */
export async function publish(
  markdown: string,
  { id, width }: { id: string; width?: number },
): Promise<PublishedDiagram> {
  const result = await prepareDocument(markdown, {
    instanceId: id,
    theme: "auto",
    strict: true,
    width,
  });
  if (!result.ok) {
    const [first] = result.diagnostics;
    throw new Error(`The "${id}" diagram failed to compile. ${first?.message} ${first?.repair}`);
  }
  const root = result.value.roots[0];
  if (!root) throw new Error(`The "${id}" example has no Relay diagram in it.`);
  const times: StepTimes = {};
  for (const { scene } of root.views) {
    const steps = scene.story?.steps ?? [];
    times[scene.path] = steps.map(({ id, start, settleAt, end }) => ({ id, start, settleAt, end }));
  }
  return { html: root.html, times };
}
