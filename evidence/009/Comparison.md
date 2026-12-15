# Switchboard visual review

Open the linked originals at full size to judge the text. Table cells shrink the captures independently. The [width measurements](bounds.json) use the real browser size. The [live preview](http://127.0.0.1:4319/#platform) includes scrolling and navigation.

## Platform at 1120 px

Follow Web app through Orders to the store, then trace the event and retry branches. Check the position of the two writers and the headings. The production question is whether an author will accept this placement without moving anything.

| Composed design | Generated from Markdown |
| --- | --- |
| ![Board 11](../../mocks/screenshots/languages/platform-switchboard-1120.png) | ![Phase 2](screens/platform-light-1120-figure.png) |

| Earlier automatic mock | Dagre with extra routing from 001 |
| --- | --- |
| ![Earlier platform](../../mocks/screenshots/figures/platform-plain-1120-light.png) | ![Dagre](../001/img/platform-base-dagre-D5-split-ranks.png) |

The mock and Dagre are historical controls with different measurements. Only the generated column uses the integrated proof. See [the unannotated result](screens/plain-platform-light-1120-figure.png) and [the first phone viewport](screens/platform-light-360.png).

## Interiors at 360 px

| Composed design | Generated with 328 px of space |
| --- | --- |
| ![Orders target](../../mocks/screenshots/languages/inside-orders-switchboard-360.png) | ![Orders](screens/platform-orders-light-360-figure.png) |
| ![Payment client target](../../mocks/screenshots/languages/inside-payment-client-switchboard-360.png) | ![Payment client](screens/platform-orders.payclient-light-360-figure.png) |

The generated layouts trade vertical travel for legibility. Check whether the first useful handoff is visible early enough in each one.

## Original landing pages at 360 px

| Original poster | Generated poster |
| --- | --- |
| ![rr](references/rr-original-360-poster.png) | ![Relay rr](references/rr-relay-360-poster.png) |
| ![Foreman](references/foreman-original-360-poster.png) | ![Relay Foreman](references/foreman-relay-360-poster.png) |

The [reference report](references/README.md) pairs release, claim, answer and arrival events and describes timing differences. Compare the surrounding controls using the [rr](screens/rr-light-360.png), [Foreman](screens/foreman-light-360.png) and [Billing](screens/billing-light-360.png) first screens.

## Plain graphs at 360 px

| Beautiful Mermaid | Generated without Relay comments |
| --- | --- |
| ![Checkout](../../experiments/008/captures/checkout.beautiful.360.png) | ![Checkout](screens/plain-checkout-light-360-figure.png) |
| ![Billing](../../experiments/008/captures/billing.beautiful.360.png) | ![Billing](screens/plain-billing-light-360-figure.png) |

Check whether the fork and the rejoin can be read on the first pass. A simple chain is the harder case for proving visual differentiation. Compare the unfamiliar [ticket kiosk in grayscale](screens/transfer-gray-360.png) as well.
