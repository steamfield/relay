/** Prepares the two drawings of the checkout file for the page. Runs only at build time. */
import mermaidSvg from "../../diagrams/checkout.mermaid.svg?raw";
import type { PublishedDiagram } from "../../diagrams/publish";

/** The id Mermaid gave its drawing. Every other id and every style rule in the file starts with it. */
const MERMAID_ID = "mermaid-checkout";

const RELAY_DRAWING = /<svg[^>]*data-layout="(?:wide|compact)"[\s\S]*?<\/svg>/g;
const RELAY_FIT = /class="relay-map" data-fit="(\d+)"/;

/** Relay's drawing at both widths, and the column in pixels from which the wide one shows. */
export type RelayStill = { svgs: string; fit: string };

/**
 * Returns Mermaid's own drawing with its ids renamed, so the page can hold it more than once.
 *
 * @param id Unique on the page.
 */
export function mermaidDrawing(id: string): string {
  return mermaidSvg.replaceAll(MERMAID_ID, id);
}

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
