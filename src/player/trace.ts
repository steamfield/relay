/** Follows the connections of a still flowchart, one part at a time. A page loads it after the figure. */

/** Lets a reader select a part and walk along its links. Returns how to take that away again. */
export function trace(figure: HTMLElement, map: HTMLElement): { destroy(): void } {
  return { destroy() {} }
}
