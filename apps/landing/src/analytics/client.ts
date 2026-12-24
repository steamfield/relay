/** The only module that loads posthog-js. Without cookies or storage, and never on Playground. */
import type { HumanGate } from "@steamfield/ui/human-gate";
// The slim build has no recorder, surveys or autocapture in it, and is half the size.
import posthog, { type PostHogConfig } from "posthog-js/dist/module.slim";
import type { SiteEvent } from "./events";
import { withoutVisitorDetails } from "./privacy";

/** What sends the site's own events. */
export type Analytics = { track: (event: SiteEvent) => void };

/** PostHog's project is shared by several sites, so every event says which one it came from. */
const SITE = { site: "relay" };

const config: Partial<PostHogConfig> = {
  api_host: "https://us.i.posthog.com",
  cookieless_mode: "always",
  // Cookieless mode already saves nothing. This also skips trying out the storage it won't use.
  persistence: "memory",
  person_profiles: "identified_only",
  disable_capture_url_hashes: true,
  // PostHog would also keep advertisers' click IDs. `privacy.ts` picks out the campaign.
  save_campaign_params: false,
  before_send: (event) => event && withoutVisitorDetails(event),

  // `startClient` sends the page view itself, once someone is there.
  capture_pageview: false,
  capture_pageleave: false,

  // Also stops the project's settings from loading, so nothing below can be turned on from there.
  advanced_disable_flags: true,
  disable_external_dependency_loading: true,
  autocapture: false,
  rageclick: false,
  capture_heatmaps: false,
  capture_dead_clicks: false,
  capture_exceptions: false,
  capture_performance: false,
  disable_session_recording: true,
  enable_recording_console_log: false,
  disable_surveys: true,
  disable_conversations: true,
  disable_product_tours: true,
  logs: { captureConsoleLogs: false },
};

/**
 * Sends the page view, and returns what sends the rest. Every event waits for `gate`, which opens at
 * the first real input, so crawlers aren't counted.
 */
export function startClient(key: string, gate: HumanGate): Analytics {
  posthog.init(key, config);
  const send = (name: string, properties: Partial<SiteEvent> = {}) =>
    gate.whenHuman(() => posthog.capture(name, { ...SITE, ...properties }));
  send("$pageview");
  return { track: ({ name, surface }) => send(name, { surface }) };
}
