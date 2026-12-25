/** How long a new width must hold before slow work is done again, in milliseconds. */
export const RESIZE_SETTLES_AFTER = 150;

/**
 * Calls `onChange` when an element gets wider or narrower, for the life of the page. A change of
 * height alone doesn't count, and neither does hiding it.
 *
 * @param settle How long the width must hold first, in milliseconds. Zero reports every change.
 */
export function watchWidth(element: HTMLElement, onChange: () => void, settle = 0): void {
  let width = element.clientWidth;
  let settling: ReturnType<typeof setTimeout> | undefined;
  const report = () => {
    if (element.clientWidth === width || element.clientWidth === 0) return;
    width = element.clientWidth;
    onChange();
  };
  new ResizeObserver(() => {
    clearTimeout(settling);
    if (settle === 0) report();
    else settling = setTimeout(report, settle);
  }).observe(element);
}
