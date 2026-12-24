import { expect, it } from "vitest";
import { withoutVisitorDetails } from "./privacy";

it("cuts the page to its path and the referrer to its origin, and drops search words", () => {
  const event = {
    event: "$pageview",
    properties: {
      site: "relay",
      $current_url: "https://relay.steamfield.io/docs/render/?email=a@b.example#errors",
      $referrer: "https://www.google.com/search?q=draw+my+secret+system",
      ph_keyword: "draw my secret system",
    },
  };
  expect(withoutVisitorDetails(event)).toEqual({
    event: "$pageview",
    properties: {
      site: "relay",
      $current_url: "https://relay.steamfield.io/docs/render/",
      $referrer: "https://www.google.com",
    },
  });
});

it("keeps PostHog's word for a visit without a referrer", () => {
  const properties = { $current_url: "https://relay.steamfield.io/", $referrer: "$direct" };
  expect(withoutVisitorDetails({ properties })).toEqual({ properties });
});

it("keeps the campaign a shared link names, and nothing else from the query", () => {
  const address =
    "https://relay.steamfield.io/?utm_source=reddit&utm_campaign=launch-0.1&utm_medium=a%40b.example&gclid=1";
  expect(withoutVisitorDetails({ properties: { $current_url: address } })).toEqual({
    properties: {
      $current_url: "https://relay.steamfield.io/",
      $referrer: undefined,
      utm_source: "reddit",
      utm_campaign: "launch-0.1",
    },
  });
});
