# RFC 006 · Prove VS Code coexistence

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [007](007-navigation.md), [008](008-readers.md), [009](009-proof.md) |
| Directly unblocks | [010](010-foundation.md) |
| Owns | `experiments/006` |
| Product plans | [02](../Plans/02-static/02-feasibility.md), [06c](../Plans/03-motion/apps/06c-vscode.md) · [P8, P10, P11](../Product.md#what-ships) |

**Decision · [Dedicated side preview](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md).** In VS Code 1.150.0 a competing plugin could consume all three marked fences. The side panel retained the four connected Shop views. The probe used placeholder SVG and hand-marked positions. [010](010-foundation.md) replaces those inputs. [023](023-vscode.md) and [024](024-candidate.md) verify the installed extension. Reconsider a native hook only with a documented ownership guarantee and a passing competing-plugin test.

## Experiment

- [x] Create an isolated extension experiment with a local static SVG placeholder and a delayed mock renderer. Use [the mixed document](../Examples/relay-walkthrough.md) and [nested examples](../Examples/shop.md). Use hand-marked expected ranges so neither a parser nor a shipping reader is required.
- [x] Try the documented [Markdown contribution surface](https://code.visualstudio.com/api/extension-guides/markdown-extension). Vary activation order with native Mermaid enabled, add a second Markdown extension and refresh unsaved edits. Count rendered roots and inspect the untouched sequence. Check whether adjacent sibling fences can be associated before rendering.
- [x] Compare a dedicated side preview. Switch documents while results are pending, close and reopen split panes, change themes and relaunch without the development extension. Check diagnostic navigation against a quoted Unicode example. Exercise Restricted Mode with local assets and a clean profile.
- [x] Record exact desktop versions, startup, webview offline emulation, source access and cleanup. Full host offline verification stays in 024. Capture the error when a hook loses ownership. Avoid relying on another extension’s generated HTML.

## Decision

Use **Relay: Open Side Preview** in v1. The [claim control](https://github.com/steamfield/relay/blob/research-archive/evidence/006/claim.log) demonstrates a possible conflict. Its prevalence in installed extensions is unknown. The [stale control](https://github.com/steamfield/relay/blob/research-archive/evidence/006/stale.log) also establishes that the editor must reject late results on document switches.

**Exit evidence.** Provide a reproducible install and removal procedure, observed matrix, chosen contribution points and the minimum editor contract. A placeholder proves coexistence only. Verify real diagrams again in the packaged extension.

Record the decision and checks in `evidence/006/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
