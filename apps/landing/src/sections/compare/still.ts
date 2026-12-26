/** Draws the compared sequence as a still. Runs only at build time. */
import { renderSvg } from "@steamfield/relay/render";
import type { PublishedRoot } from "../../diagrams/publish";
import { type Still, stillOf } from "../../diagrams/still";

/** The title and description of a drawing that stands alone. The page names the drawing itself. */
const OWN_NAME = /<title[\s\S]*?<\/title><desc[\s\S]*?<\/desc>/;

/**
 * Draws a sequence the way Relay exports one. A figure's names keep an empty line for the states they
 * show during play, and this drawing never plays.
 * @throws {Error} When Relay can't draw it, or `stillOf` refuses its figure.
 */
export function sequenceStill(diagram: PublishedRoot): Still {
  const svgs = (["wide", "compact"] as const).map((layout) => {
    const drawn = renderSvg(diagram.scene, { layout });
    if (!drawn.ok) throw new Error(drawn.diagnostics[0]?.message);
    return drawn.value
      .replace(OWN_NAME, "")
      .replace('role="img" aria-labelledby="relay-title relay-desc"', 'aria-hidden="true"');
  });
  return { svgs: svgs.join(""), fit: stillOf(diagram.html).fit };
}
