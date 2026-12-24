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
