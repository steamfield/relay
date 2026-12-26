/** Takes the drawing out of a published figure, to show it as a still. Runs only at build time. */

const DRAWINGS = /<svg[^>]*data-layout="(?:wide|compact)"[\s\S]*?<\/svg>/g;
const FIT = /class="relay-map" data-fit="(\d+)"/;

export type Still = {
  /** The wide drawing and the one for a narrow column. Relay's styles show the one that fits. */
  svgs: string;
  /** The narrowest column that shows the wide drawing, in pixels. */
  fit: string;
};

/**
 * Takes the first screen's drawing, without the walkthrough and what a player needs.
 *
 * @param html A figure as Relay publishes it.
 * @throws {Error} When the figure has no wide and compact drawing, or doesn't say which column fits.
 */
export function stillOf(html: string): Still {
  // A figure holds its own two drawings first. Any after that belong to the parts inside it.
  const drawings = html.match(DRAWINGS)?.slice(0, 2) ?? [];
  if (drawings.length < 2)
    throw new Error("The figure for a still has no wide and compact drawing in it.");
  const fit = FIT.exec(html)?.[1];
  if (!fit)
    throw new Error("The figure for a still has no data-fit, the column its wide drawing needs.");
  return { svgs: drawings.join(""), fit };
}
