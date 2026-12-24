/** Takes out of an event what could say more about a visitor than which page they read. */

/** The part of a PostHog event this module reads and changes. */
type Captured = { properties: Record<string, unknown> };

/**
 * The same event with the page's address cut to its path, the referrer cut to its origin, and no
 * search words. PostHog reads search words out of the full referrer, so cutting that isn't enough.
 */
export function withoutVisitorDetails<Event extends Captured>(event: Event): Event {
  const { ph_keyword: _searchWords, ...properties } = event.properties;
  return {
    ...event,
    properties: {
      ...properties,
      $current_url: rewriteAddress(properties.$current_url, (url) => url.origin + url.pathname),
      $referrer: rewriteAddress(properties.$referrer, (url) => url.origin),
    },
  };
}

/** Leaves alone what isn't a web address, such as PostHog's `$direct` for a visit without a referrer. */
function rewriteAddress(address: unknown, rewrite: (url: URL) => string): unknown {
  if (typeof address !== "string" || !/^https?:/.test(address)) return address;
  return rewrite(new URL(address));
}
