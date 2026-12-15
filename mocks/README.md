# Switchboard reference pack

Start at the [active board](11-visual-languages.html) or browse the [index](index.html). The [design system](../DESIGN.md) and [language](../Language.md) take precedence over any prototype behavior. Use the [review notes](REVIEW.md) to distinguish targets from open issues. The mock renderer is disposable.

| Use | Reference | How to read it |
| --- | --- | --- |
| Composition | [Platform target](screenshots/languages/platform-switchboard-1120.png) and [prototype output](screenshots/figures/platform-plain-1120-light.png) | Compare grouping, density and routing. The prototype uses role hints and thick links despite its filename. Use the [platform fixture](../Examples/platform.md) for identical input between candidates. |
| Components | [Sheet](design-system.html), [rr](03-rr.html), [Foreman](04-foreman.html), [billing](05-billing.html) | Preserve the reference facts. The composed rr example shows a different moment and peer count from the canonical busy poster. |
| Reading | [Default embed](screenshots/figures/quiet-checkout-680.png), [expanded player states](06-player.html), [phone](07-compact.html), [motion](08-motion.html) | Keep the walkthrough collapsed by default. Use the explicit preview and resume labels in the spec. |
| Navigation | [Nested examples](11-visual-languages.html#inside), [Orders on a phone](screenshots/languages/inside-orders-switchboard-360.png), [Payment client on a phone](screenshots/languages/inside-payment-client-switchboard-360.png) | Hand-composed targets. Confirm automatic output separately. |
| Comparison | [Original pages and Mermaid baselines](01-baselines.html), [general architectures](09-system-design.html), [study protocol](study/README.md) | Retain these as controls and stress cases. No reader results yet. |

## Reproduce a reference

Open the HTML files locally. The [figure harness](figure.html?scene=rr&step=busy&w=1120) accepts scene, width, step or elapsed time, theme and mode. The [composition harness](comp.html?d=ordersPhone) draws selected hand-placed frames. Run `PLAYWRIGHT_ROOT="$(npm root -g)" node mocks/tools/capture.mjs` from the project root with Playwright and Chromium installed. Append a substring such as `boards/` for a subset. The script writes only active captures.

The historical pack is isolated in `archive/`. Its review notes and rejected treatments do not define release requirements.
