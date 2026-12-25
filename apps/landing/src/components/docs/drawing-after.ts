/** The drawing a listing belongs to: the one straight after it. */
export function drawingAfter(listing: Element): HTMLElement | undefined {
  const next = listing.nextElementSibling;
  return next instanceof HTMLElement && next.matches(".relay-figure, [data-relay-root]")
    ? next
    : undefined;
}
