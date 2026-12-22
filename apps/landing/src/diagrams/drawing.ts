/** Finds the layout on screen. Relay publishes a wide and a compact one and hides the other. */
export function visibleDrawing(host: Element): SVGSVGElement | undefined {
  return [...host.querySelectorAll<SVGSVGElement>("svg[data-layout]")].find(
    (svg) => svg.getClientRects().length > 0,
  );
}
