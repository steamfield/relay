/** The two drawings that don't run: Relay's exported SVG and Mermaid's own. Runs only at build time. */
import { prepareDocument } from "relay-diagrams/publish";
import { renderSvg, type SvgOptions } from "relay-diagrams/render";
import mermaidDark from "../../diagrams/checkout.mermaid.dark.svg?raw";
import mermaidLight from "../../diagrams/checkout.mermaid.svg?raw";

export type Still = Required<Pick<SvgOptions, "layout" | "theme">> & { svg: string };

const VARIANTS = [
  { layout: "wide", theme: "light" },
  { layout: "wide", theme: "dark" },
  { layout: "compact", theme: "light" },
  { layout: "compact", theme: "dark" },
] as const;

/**
 * Exports the first diagram in `markdown` at one step, for both themes and both layouts.
 *
 * @param width The column the wide drawing is composed for, in pixels.
 * @throws {Error} When the example doesn't compile or has no such step, with Relay's own diagnostic.
 */
export async function exportStep(markdown: string, step: string, width: number): Promise<Still[]> {
  const prepared = await prepareDocument(markdown, { strict: true, width });
  if (!prepared.ok)
    throw new Error(`The SVG example failed to compile. ${prepared.diagnostics[0]?.message}`);
  const scene = prepared.value.roots[0]?.views[0]?.scene;
  if (!scene) throw new Error("The SVG example has no Relay diagram in it.");
  return VARIANTS.map(({ layout, theme }) => {
    const drawn = renderSvg(scene, { layout, theme, step });
    if (!drawn.ok)
      throw new Error(`The step "${step}" can't be exported. ${drawn.diagnostics[0]?.message}`);
    // Every export names its title and description the same way, and these share one page.
    const svg = drawn.value.replaceAll(/relay-(title|desc)/g, `still-${layout}-${theme}-$1`);
    return { layout, theme, svg };
  });
}

/** Mermaid's drawing for each theme, unaltered. The ids get a prefix because one page holds several. */
export const mermaidDrawings = {
  light: mermaidLight.replaceAll("mermaid-checkout", "hosts-mermaid-light"),
  dark: mermaidDark.replaceAll("mermaid-checkout", "hosts-mermaid-dark"),
};
