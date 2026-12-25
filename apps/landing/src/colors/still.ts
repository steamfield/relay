/** Takes the drawing out of a published figure. Runs only at build time. */

const DRAWINGS = /<svg[^>]*data-layout="(?:wide|compact)"[\s\S]*?<\/svg>/g;
const FITS = /class="relay-map" data-fit="(\d+)"/;

export type Still = {
  /** The wide drawing and the one for a narrow column. Relay's styles show the one that fits. */
  svgs: string;
  /** The narrowest column that shows the wide drawing, in pixels. */
  fit: string;
};

/**
 * Leaves out the walkthrough and what a player needs, so the drawing stays a still of its first screen.
 * @throws {Error} When the figure isn't made the way Relay makes them.
 */
export function stillOf(html: string): Still {
  const svgs = html.match(DRAWINGS) ?? [];
  const fit = FITS.exec(html)?.[1];
  if (svgs.length !== 2 || !fit)
    throw new Error("The figure for a still has no wide and compact drawing in it.");
  return { svgs: svgs.join(""), fit };
}
