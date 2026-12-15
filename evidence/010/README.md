# RFC 010 · Foundation decisions

15 December 2026 · Astra · [Phase 3 handoff](../016/README.md)

The owner approved starting Phase 3 after reviewing the Phase 2.1 motion revision. These are provisional engineering decisions for local QA. [Reader sessions](../008/README.md), [reference reviews](../009/README.md) and platform checks remain open. Revisit affected contracts if those results change the decision.

## Build and verify

Use macOS with Node 24.21.0 and npm 11.19.0 to reproduce the recorded run. The Phase 3 [lockfile](../../package-lock.json) SHA-256 is `1d4877c4741b24ccb9a05564a01db51821ea62ee9648979be56b1bc77f83aa45`.

```sh
npm ci
node_modules/.bin/playwright-core install chromium
npm run verify
npm run start:static
```

The working tree and a fresh copy without installed dependencies or build output both passed 153 tests. The fresh copy used the local npm cache with `npm ci --offline` and the installed Chromium build. The [workflow](../../.github/workflows/library.yml) is configured for Linux. Hosted CI has not run. The [consumer check](../../scripts/consumer.mjs) packs the library, installs it outside the repository, checks TypeScript imports and renders in Node without browser globals.

Keep one private ESM package. Only the built `dist` directory supplies runtime files. TypeScript 5.9.3 checks the [shared types](../../src/contract.ts) and entries in strict mode. The ported scanner and parts of layout remain JavaScript. [Contract tests](../../tests/contracts.test.mjs) exercise real producers in this package. Independent builds of the five modules without their siblings remain unverified.

## What the evidence supports

| Area | Decision and cost | Revisit when |
| --- | --- | --- |
| [Source](../011/README.md) | Use the bounded scanner. Both Mermaid pins require a DOM and lack original ranges. Keep them as development oracles. Document the smaller grammar. | A supported fixture changes meaning or authors cannot repair a rejected graph. |
| [Type](../002/README.md) | Use the system-1 envelope, NFC and explicit text settings. Wider boxes avoid reliance on a downloadable font. No font redistributes with the library. | Actual ink or fallback fails. Repeat on Firefox, Windows, Android, Linux and real 200% zoom before accepting the metrics. |
| [Placement](../013/README.md) | Use ELK Layered 0.12.2. Relay handles ports, stacking, heading clearance, label lanes and rejection. Cap attempts at three regular or five dense. Dagre required more routing work and missed widths. | Readers lose routes or vertical travel becomes excessive. The [integration costs](../009/README.md) and compiler size favor a worker for browser authoring. Static readers need no engine. |
| [Time](../012/README.md) and [transport](../015/README.md) | Retain step checkpoints and bounded phase writes from the [scale retest](../004/README.md). Pay for validating the complete scene, index and narration before enhancement. | Real reader load, memory or seek costs exceed the budget. |
| [Markdown](../014/README.md) | Use each host parser with shared selection, revision and exact UTF-16 ranges. Refuse uncertain edits. A second parser adds weight to the full document entry. | An editor normalizes differently or a publisher must consume an existing tree. |
| [Navigation](../007/README.md) | Keep a history per figure, a paused checkpoint per view and ancestor truncation. Preserve the approved camera motion and step replay when building the player. | Readers confuse Back with an ancestor jump or lose the interrupted parent. |
| [Editor](../006/README.md) | Offer an explicit side preview. A competing extension can claim all marked fences in the native hook. The extra panel needs its own request lifetime. | A packaged coexistence test establishes a reliable embedded path. |

## Import and host checks

[Browser bundles](imports.json) are minified ESM measured independently. Gzip bytes were 8,097 for source, 928 for story, 6,400 for payload, 11,072 for render, 466,265 for layout, 85,150 for Markdown and 484,606 for core. Do not add them together. The [check](../../scripts/bundles.mjs) follows transitive inputs. An isolated build importing layout from the built story entry failed that check. Repeat the negative control against the player once 017 adds that entry. No proof, mock or evidence module ships.

The local sibling steamfield-ui 0.7.0 was packed with scripts disabled and installed from the archive in an empty consumer with `npm install --omit=peer --ignore-scripts --offline`. Only that package was added. Importing `@steamfield/ui/playback`, constructing `createPlaybackGate(null, {autoStart:false, duration:10000})` and destroying it succeeded without a UI framework. Its gate still imports internal errors and motion as in [004](../004/README.md). Keep the adapter guards for late callbacks and visible stalls. Browser clock parity and lifecycle checks belong to 017 before adding a runtime dependency.

The [isolated desktop harness](editor.mjs) reuses the 006 fixtures. With VS Code 1.150.0 installed, run `node evidence/010/editor.mjs` after building. [Trace](editor.jsonl) records all four Shop views with 4, 4, 4 and 5 nodes including boundaries. The native preview retained three Mermaid graphs and one sequence. Reopening revision 2 rejected generation 4 and displayed generation 6. The Unicode error selected exactly INVALID at zero-based line 6, columns 11–18. The temporary profile was removed. Only the webview went offline. VSIX installation, extension disable and full-host offline checks remain with 023.
