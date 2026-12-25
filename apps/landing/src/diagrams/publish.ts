/** Compiles a Markdown example into the figures a section shows. Runs only at build time. */
import type { Diagram } from "@steamfield/relay";
import { type PreparedRoot, type PublishOptions, prepareDocument } from "@steamfield/relay/publish";
import { compileError, misfitError, paletteError, problemOf } from "./problem";
import { type StepTimes, timesOf } from "./times";

export type PublishedDiagram = {
  /** The figures, as Relay publishes them. */
  html: string;
  /** When each step starts and settles, for the scripts that play the diagram. */
  times: StepTimes;
};

/** A published figure with what it draws, for a picture of it that never plays. */
export type PublishedRoot = PublishedDiagram & { scene: Diagram };

export type DiagramOptions = Pick<PublishOptions, "colors" | "plain" | "width"> & {
  id: string;
  mustFit?: boolean;
};

function publishedRoot({ html, views }: PreparedRoot): PublishedRoot {
  const [first] = views;
  if (!first) throw new Error("A published figure has no diagram in it.");
  const times: StepTimes = {};
  for (const { scene } of views) times[scene.path] = timesOf(scene);
  return { html, scene: first.scene, times };
}

/**
 * Publishes every diagram in `markdown`, in the order they are written. Diagrams that link to each
 * other have to be published together.
 *
 * @param id Unique on the page: figures sharing one would share element ids.
 * @param width The column the wide drawing is composed for, in pixels.
 * @param mustFit Refuses a document with a drawing that had to turn or would scroll in that column.
 * @param colors A site's own colors. They have to be easy to read, so a warning about them is an error.
 * @param plain Also draws a diagram that has none of Relay's lines in it.
 * @throws {Error} When the example doesn't compile or fit, with Relay's own diagnostic.
 */
export async function publishAll(
  markdown: string,
  { id, width, colors, plain, mustFit = false }: DiagramOptions,
): Promise<[PublishedRoot, ...PublishedRoot[]]> {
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
  const { roots } = result.value;
  const [first, ...rest] = roots;
  if (!first) throw new Error(`The "${id}" example has no Relay diagram in it.`);
  // Relay gives no advice about the shape of a flowchart that never asked for it.
  if (mustFit && roots.some(({ views }) => views.some(({ fit }) => fit.kind !== "fits")))
    throw new Error(`The "${id}" diagram doesn't fit its column.`);
  return [publishedRoot(first), ...rest.map(publishedRoot)];
}

/**
 * Publishes the first diagram in `markdown`. The others are still checked.
 *
 * @throws {Error} When `publishAll` does.
 */
export async function publish(markdown: string, options: DiagramOptions): Promise<PublishedRoot> {
  const [first] = await publishAll(markdown, options);
  return first;
}
