/** Exports one step of a diagram as SVG files. Runs only at build time. */
import { prepareDocument } from "@steamfield/relay/publish";
import { renderSvg, type SvgOptions } from "@steamfield/relay/render";
import { compileError, problemOf } from "../../diagrams/problem";

export type Still = Required<Pick<SvgOptions, "layout" | "mode">> & { svg: string };

const VARIANTS = [
  { layout: "wide", mode: "light" },
  { layout: "wide", mode: "dark" },
  { layout: "compact", mode: "light" },
  { layout: "compact", mode: "dark" },
] as const;

/**
 * Exports the first diagram in `markdown` at one step, in both modes and both layouts.
 *
 * @param width The column the wide drawing is composed for, in pixels.
 * @throws {Error} When the example doesn't compile or has no such step, with Relay's own diagnostic.
 */
export async function exportStep(markdown: string, step: string, width: number): Promise<Still[]> {
  const prepared = await prepareDocument(markdown, { strict: true, width });
  if (!prepared.ok) throw compileError("The SVG example", prepared.diagnostics.map(problemOf)[0]);
  const scene = prepared.value.roots[0]?.views[0]?.scene;
  if (!scene) throw new Error("The SVG example has no Relay diagram in it.");
  return VARIANTS.map(({ layout, mode }) => {
    const drawn = renderSvg(scene, { layout, mode, step });
    if (!drawn.ok) throw compileError(`The step "${step}"`, drawn.diagnostics.map(problemOf)[0]);
    // Every export names its title and description the same way, and these share one page.
    const svg = drawn.value.replaceAll(/relay-(title|desc)/g, `still-${layout}-${mode}-$1`);
    return { layout, mode, svg };
  });
}
