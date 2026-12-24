/** Says which click is which event. Reads only the element and the page's path. */
import type { SiteEvent } from "./events";

/** The event a click on `target` stands for, or `null` when it isn't one the site counts. */
export function eventOf(_target: Element, _path: string): SiteEvent | null {
  return null;
}
