/** Reads what Relay drew: its two layouts and its links. */

/** The layout on screen. Relay publishes a wide and a compact one and hides the other. */
export function visibleDrawing(host: Element): SVGSVGElement | undefined {
  return [...host.querySelectorAll<SVGSVGElement>("svg[data-layout]")].find(
    (svg) => svg.getClientRects().length > 0,
  );
}

/** A dashed line's pattern is its dash array, which GSAP's DrawSVG would overwrite. */
export function isDashed(line: Element): boolean {
  return line.hasAttribute("stroke-dasharray");
}
