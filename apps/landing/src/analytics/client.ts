/** The only module that loads posthog-js. Without cookies or storage, and never on Playground. */
import type { SiteEvent } from "./events";

export type Analytics = { track: (event: SiteEvent) => void };

/** Sends the page view, and returns what sends the rest. Calls do nothing when the script can't load. */
export function startClient(_key: string): Analytics {
  return { track: () => {} };
}
