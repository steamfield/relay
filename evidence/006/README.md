# RFC 006 · VS Code coexistence

[RFC 006](../../RFCs/006-editor.md) · Responsible: editor research delegate · 2026-12-14

## Decision and stopping condition

Test whether a documented Markdown hook can own each marked fence exactly once, keep a connected shop view group, preserve position mapping and leave ordinary Mermaid to the built-in renderer. Compare against an explicit side preview over editor buffers. Stop once a repeatable ownership counterexample and a passing side run are captured, or after 20 minutes of desktop trials. Any unavailable trial will be identified here.

## Recommendation

Ship **Relay: Open Side Preview** in v1. Register an explicit command and a webview panel. Subscribe to open Markdown text-buffer changes, active editor changes and panel disposal. Leave standard Markdown preview contributions out of the shipping extension.

The native hook rendered each marked fixture fence once with a cooperative peer. It also associated adjacent shop fences before HTML generation. A second extension using the same documented contribution could replace the marked fence tokens before Relay's pass. The mixed preview then showed three peer placeholders and zero Relay roots, with the ordinary sequence still intact. The side preview showed the shop group in that same host. This is a constructed conflict on the public contribution surface. It establishes the missing ownership guarantee and does not estimate the prevalence of conflicts among Marketplace extensions.

## Environment and inputs

- Desktop VS Code **1.150.0 arm64**, build `c1c08d4bc39acf595a956a93846b9cd257d466af`, with bundled `vscode.mermaid-markdown-features` **10.0.0**. macOS **27.2.1** build **26B131**. Chrome **150.0.7871.250** in the desktop process, workbench viewport **1440 × 900** CSS pixels. Startup took 341–375 ms from subprocess launch to a discoverable workbench target. Render completion was outside that measurement.
- Node **24.21.0**, npm **11.19.0**, Playwright Core **1.66.0** pinned in [package-lock.json](../../experiments/006/package-lock.json), attaching to the installed desktop over loopback. The project directory had no Git metadata. The evidence identifies the source examples by digest. Experiment SHA-256 is `25dde28b50f5cc6efc3b1f25bd971ececc9d8a9a5216990cd5ca55079bcb9f9c`, computed from the standard SHA-256 listing of `.gitignore`, `extension.cjs`, `package.json`, `package-lock.json`, `peer/extension.cjs`, `peer/package.json` and `run.mjs` in that order.
- [Mixed article](../../Examples/relay-walkthrough.md) SHA-256 `baabd9621d7ef629cd525a69a6ad341ffd619be70f90391739c683087b1a0c0d`. Marked opening lines 5, 15, 41. The initial dirty variant prepends two lines and expects 7, 17, 43. The delayed variant prepends a synthetic line used to schedule a slow revision. The ordinary sequence and text fence are copied intact.
- [Shop](../../Examples/shop.md) SHA-256 `01727cd936cd6e394ecac38f68e421b8a8f0b1db8ee453cbd4fb0c8dfaac3ab2`. The four marked opening lines are 5, 32, 44, 67. The offline dirty variant appends one line of prose. The diagnostic variant is a generated blockquote with a fenced `mermaid` block, a non-BMP emoji and an accented BMP character before `INVALID`.
- The side path substitutes hand-marked ranges and view IDs for the source parser and document resolver. Its local inline SVG substitutes for the renderer and a delayed task substitutes for actual preparation. The native path uses markdown-it fence maps and a fixture-specific grouping pass. The four connected figures prove grouping across sibling fences, with view traversal left to the packaged reader.

## Observations

| Trial | Observed outcome |
| --- | --- |
| Native hook with cooperative peer, built-in Mermaid activated first | Three Relay roots and one ordinary Mermaid sequence. The sequence retained Mailer, Provider, Receipt and Accepted. The unsaved two-line insertion moved all three Relay roots to the expected lines. Shop produced four figures in one attached group, in path order. [Normal run](normal.log) |
| Peer activated before built-in Mermaid | Same assertion set. Relay's test controller was already active in both runs. Reversing eager activation and development-path arguments does not establish a universal markdown-it callback ordering rule. [Reverse run](reverse.log) |
| Peer claims marked fences | The native preview produced three `PEER_OWNS_MARKED_FENCE` elements, zero Relay roots and the original sequence. The side group still rendered. The harness recorded the ownership error and exited 1 deliberately. The restored cooperative run returned the roots. [Claim control](claim.log), [restored run](normal.log) |
| Side stale-result control | Turning off the generation/revision guard let the slow mixed article overwrite Shop after the document switch. The assertion failed. Restoring the guard preserved Shop and logged both stale and disposed work during the subsequent close/reopen. [Stale control](stale.log), [restored run](normal.log) |
| Side-only behavior | With the Relay native hook bypassed, standard Markdown initially rendered three built-in flowcharts and the original sequence. The side preview rendered the four separate Relay figures as an attached Shop group. [Side-only run](side-only.log) |
| Side theme, offline and diagnostic | Dark-to-light theme changed the webview theme while preserving figures. An unsaved Shop revision refreshed the group under webview network-offline emulation. Closing during pending work disposed that result. Reopening on the quoted Unicode example and pressing Enter on the diagnostic selected `INVALID` at zero-based VS Code coordinates line 3, UTF-16 columns 13–20. This ran in a new Restricted Mode workspace. [Normal run](normal.log) |
| Fresh launch without the development extensions | The built-in Markdown preview rendered three Mermaid flowcharts and one sequence, with zero Relay figures. Every run removed its temporary profile. [Cold removal run](disabled.log) |

## Reproduction and removal

Run from the project root. The default executable is the installed macOS VS Code desktop. Use `RELAY_CODE` to select another VS Code desktop executable.

```sh
cd experiments/006
npm ci --ignore-scripts
node run.mjs claim      # expected exit 1 with ownership error
node run.mjs stale      # expected exit 1 with stale-result assertion
node run.mjs normal     # restored checks, expected exit 0
node run.mjs reverse    # opposite eager activation order, expected exit 0
node run.mjs side-only  # stock Markdown plus Relay side panel, expected exit 0
node run.mjs disabled   # fresh desktop with neither development extension, expected exit 0
```

The runner creates a fresh workspace containing copies of the two source examples and generated Unicode Markdown. Each desktop has its own `--user-data-dir` and `--extensions-dir`. The runner loads the experiment via `--extensionDevelopmentPath`, so there is no VSIX, Marketplace install or change to the normal profile. It terminates its own desktop and removes the temporary workspace, storage and extensions directory in its cleanup block. It uses a temporary loopback DevTools port to inspect the isolated window. [VS Code CLI](https://code.visualstudio.com/docs/configure/command-line)

## Minimum editor contract

- Read the active `TextDocument` buffer at a captured version and pass immutable source, document identity and revision to shared preparation. Include the ordered source ranges, stable view IDs and the active view path in the result. Commit only while the panel, document identity and revision still match. Dispose subscriptions and pending work with the panel.
- Reveal diagnostics through the extension host using the source URI and original UTF-16 coordinates. Validate the requested revision and range against the current buffer. Use content security policy and explicit local asset roots. This spike used trusted inline fixture SVG, no workspace execution, and a local message handler for diagnostic selection. [Webview API](https://code.visualstudio.com/api/extension-guides/webview), [Workspace Trust guide](https://code.visualstudio.com/api/extension-guides/workspace-trust)
- The optional native path used `markdown.markdownItPlugins` and `extendMarkdownIt` to consume marked tokens before HTML. The documented surface supplies plugin composition but gives no ownership or priority guarantee across contributors. The spike read rendered DOM for assertions only. Its preview logic never consumed another extension's generated HTML. [Markdown extension guide](https://code.visualstudio.com/api/extension-guides/markdown-extension), [Built-in Markdown Mermaid](https://code.visualstudio.com/docs/languages/markdown#_mermaid-diagram-rendering)

## Follow-ups

- [010 Foundation](../../RFCs/010-foundation.md) should carry the side preview handoff into the typed examples. Replace fixture ranges and mock output with real buffer-derived source maps and the shared reader in [023 VS Code](../../RFCs/023-vscode.md). Verify moved and malformed fences, real adjacent and non-adjacent groups, same-URI revision races, and diagnostics that survive nested Markdown prefixes and UTF-16 conversion.
- In the [024 packaged round trip](../../RFCs/024-candidate.md), install and disable a real VSIX in a disposable profile, including a live disable/reload with an open panel. The spike covered disposal and cold exclusion only. Repeat on supported desktop operating systems and version bounds, in trusted and Restricted Mode, with a host-level network block and a clean cache. The spike emulated offline in Chromium's webview context. It did not block extension-host or desktop networking. Verify real playback with reduced motion, real resource loading and packaging, and stale diagnostic rejection.
- Reopen native integration if the supported host offers a documented way to reserve ownership of marked Mermaid while preserving ordinary Mermaid and connected document-level groups. Rerun the claiming peer, unsaved source and diagnostic checks in that host.
