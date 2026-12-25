/** Takes Relay's drawing out of a published figure, to show it as a still. Runs only at build time. */
import { renderSvg } from "@steamfield/relay/render";
import type { PublishedDiagram, PublishedRoot } from "../../diagrams/publish";

const RELAY_DRAWING = /<svg[^>]*data-layout="(?:wide|compact)"[\s\S]*?<\/svg>/g;
const RELAY_FIT = /class="relay-map" data-fit="(\d+)"/;

/** Relay's drawing at both widths, and the column in pixels from which the wide one shows. */
export type RelayStill = { svgs: string; fit: string };

/**
 * Takes the top-level drawing out of a published figure, without the player's text and data.
 * @throws {Error} When the figure isn't laid out the way Relay publishes one.
 */
export function relayStill({ html }: PublishedDiagram): RelayStill {
  const fit = RELAY_FIT.exec(html)?.[1];
  // A figure holds its own two layouts first. Any after that belong to the parts inside it.
  const layouts = html.match(RELAY_DRAWING)?.slice(0, 2) ?? [];
  if (!fit || layouts.length < 2) throw new Error("The published figure has no drawing to show.");
  return { svgs: layouts.join(""), fit };
}

/** The title and description of a drawing that stands alone. The page names the drawing itself. */
const OWN_NAME = /<title[\s\S]*?<\/title><desc[\s\S]*?<\/desc>/;

/**
 * Draws a sequence the way Relay exports one. A figure's names keep an empty line for the states they
 * show during play, and this drawing never plays.
 * @throws {Error} When Relay can't draw it.
 */
export function sequenceStill(diagram: PublishedRoot): RelayStill {
  const svgs = (["wide", "compact"] as const).map((layout) => {
    const drawn = renderSvg(diagram.scene, { layout });
    if (!drawn.ok) throw new Error(drawn.diagnostics[0]?.message);
    return drawn.value
      .replace(OWN_NAME, "")
      .replace('role="img" aria-labelledby="relay-title relay-desc"', 'aria-hidden="true"');
  });
  return { svgs: svgs.join(""), fit: relayStill(diagram).fit };
}
