# RFC 019 · Nested exploration

15 December 2026 · Astra · [Navigation contract](../../RFCs/019-explorer.md) · [Browser tests](../../tests/explorer.test.mjs)

[Mount the explorer](../../src/explorer/index.ts) on a published section with a checked view index. Each section has its own visit history, scroll positions and paused story checkpoints. A host can pass the last current path after editing. An absent destination selects the nearest surviving ancestor. A new document starts at its root.

The [entry buttons](../../src/explorer/targets.ts) follow the visible SVG as the selected step, available width and focus region change. A group uses just its heading. The [camera](../../src/explorer/camera.ts) moves the whole map around the chosen node for 540 ms in and 470 ms out. A sibling jump, skipped level or offscreen destination fades for 150 ms. Reduced motion switches immediately. Only the visible story has a mounted player.

## Reproduction

With the project dependencies and Playwright Chromium installed, run these commands from the root.

```sh
npm run build
node --test tests/explorer.test.mjs
node evidence/019/journey.mjs
```

All ten tests passed under Chromium 153.0.8010.12 on macOS. The [journey](journey.mjs) starts the local demo on an ephemeral loopback port, exercises the real worker and controls and closes the browser and server. The [trace](trace.json) includes the drawing area width in CSS pixels, active path, focused element, scroll, clock and in-flight transfer.

| Check | 1120 px page | 360 px page |
| --- | --- | --- |
| Platform starts at the entry points. The 328 px region centers Web and Mobile at a horizontal offset of 282 px. | [Platform](platform-1120.png) | [Platform](platform-360.png) |
| Tap Orders, then use Enter on Payment client. | [Orders](orders-1120.png) · [Payment client](payment-client-1120.png) | [Orders](orders-360.png) · [Payment client](payment-client-360.png) |
| Change Circuit breaker to Open gate. Ctrl+Enter keeps the current interior. | [Edited](edited-1120.png) | [Edited](edited-360.png) |
| Freeze Shop halfway through the first delivery. | [Shop](shop-1120.png) | [Shop](shop-360.png) |
| Enter Payments and play Retries to completion. | [Payments](payments-1120.png) · [Retries](retries-1120.png) | [Payments](payments-360.png) · [Retries](retries-360.png) |
| Go Back twice. Focus returns to Explore Payments. The transfer remains at 350 ms with Continue available. | [Return](returned-1120.png) | [Return](returned-360.png) |

The tests separately verify that Continue changes Payments from idle to running once. Enabling reduced motion while inside settles the suspended parent at 700 ms. Tests also exercise identical neighboring diagrams, group activation, disclosure, print, teardown, stale controllers, interruption by a sibling jump, the full parent zoom transform and restoration of both phone scroll offsets.

## Controls and outstanding work

An isolated copy of the build lost the zoom endpoint, checkpoint save, interrupted visit rule, retained ancestor, focus recovery, metric check and narrow map centering. Eight tests failed in that run. Bypassing invalid options separately failed the malformed-input check. The keyboard disclosure case failed when the active branch stayed collapsed and passed once the current view exposed its children. Restored tests all pass.

These are browser checks with emulated touch. Physical-device motion and screen-reader quality, visual approval and the unaided reader task remain open. The dense Platform overview still uses a local scroll region on phones.
