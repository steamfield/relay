/**
 * Draws one of the guide's examples in a theme. The build runs it for the drawing the page opens with. In
 * the browser it brings the whole compiler with it, so only the reader's first choice loads it.
 */
import { prepareDocument, type Theme } from "@steamfield/relay/publish";
import { type Problem, problemOf } from "../diagrams/problem";
import { type Still, stillOf } from "../diagrams/still";
import type { Details } from "./choices";
import { examples } from "./examples";

/**
 * The column the wide drawings are composed for, in pixels. The article is about 690 px beside both of
 * its side columns, so they still show there.
 */
const WIDTH = 640;

/** Starts every element id in the drawing. The page has only one at a time. */
const ID = "themes-guide";

/** Relay's own look, which a drawing leaves out. */
const RELAYS_OWN: Details = { corners: "small", line: "regular", links: "regular", font: "system" };

/** The drawing without its caption, and what the box around it needs to show it. */
export type ExampleDrawing = Still & {
  /** The variables for its colors, font and frames. Relay's own look has none. */
  style: string;
  /** What Relay calls the way colors are put on. Relay's own look has none. */
  print: string | undefined;
  details: Details;
};

export type Drawn = { ok: true; drawing: ExampleDrawing } | { ok: false; problem: Problem };

const attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];

/**
 * Draws an example for both light and dark pages. A theme Relay can't use is a problem.
 * @throws {Error} When Relay draws the example without saying why it isn't there.
 */
export async function drawExample(example: keyof typeof examples, theme: Theme): Promise<Drawn> {
  const markdown = `\`\`\`mermaid\n${examples[example].source}\n\`\`\``;
  const options = { instanceId: ID, mode: "auto", plain: true, width: WIDTH, theme } as const;
  const result = await prepareDocument(markdown, options);
  const root = result.ok ? result.value.roots[0] : undefined;
  if (!root) {
    const [reason] = result.ok ? result.value.diagnostics : result.diagnostics;
    if (!reason) throw new Error(`Relay drew nothing for the ${example} example.`);
    return { ok: false, problem: problemOf(reason) };
  }
  const { html, views } = root;
  const figure = /<figure[^>]*>/.exec(html)?.[0] ?? "";
  const { corners, line, links, font } = views[0]?.scene.look ?? RELAYS_OWN;
  return {
    ok: true,
    drawing: {
      ...stillOf(html),
      style: attribute(figure, "style") ?? "",
      print: attribute(figure, "data-print"),
      details: { corners, line, links, font },
    },
  };
}
