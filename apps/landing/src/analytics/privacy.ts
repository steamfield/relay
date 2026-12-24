/** Takes out of an event what could say more about a visitor than which page they read. */

/** The part of a PostHog event this module reads and changes. */
type Captured = { properties: Record<string, unknown> };

/** The words the owner puts in a link before sharing it, which say where a visit came from. */
const CAMPAIGN_FIELDS = ["utm_source", "utm_medium", "utm_campaign"];
/** A short label. Anything else in those fields was not written by the owner. */
const CAMPAIGN_LABEL = /^[\w.-]{1,40}$/;

/**
 * The same event with the page's address cut to its path and campaign, the referrer cut to its origin, and
 * no search words. PostHog reads search words out of the full referrer, so cutting that isn't enough.
 */
export function withoutVisitorDetails<Event extends Captured>(event: Event): Event {
  const { ph_keyword: _searchWords, ...properties } = event.properties;
  return {
    ...event,
    properties: {
      ...properties,
      ...campaignOf(properties.$current_url),
      $current_url: rewriteAddress(properties.$current_url, (url) => url.origin + url.pathname),
      $referrer: rewriteAddress(properties.$referrer, (url) => url.origin),
    },
  };
}

/** The campaign fields in an address, as PostHog names them. */
function campaignOf(address: unknown): Record<string, string> {
  if (typeof address !== "string" || !URL.canParse(address)) return {};
  const { searchParams } = new URL(address);
  return Object.fromEntries(
    CAMPAIGN_FIELDS.flatMap((field) => {
      const label = searchParams.get(field) ?? "";
      return CAMPAIGN_LABEL.test(label) ? [[field, label]] : [];
    }),
  );
}

/** Leaves alone what isn't a web address, such as PostHog's `$direct` for a visit without a referrer. */
function rewriteAddress(address: unknown, rewrite: (url: URL) => string): unknown {
  if (typeof address !== "string" || !/^https?:/.test(address)) return address;
  return rewrite(new URL(address));
}
