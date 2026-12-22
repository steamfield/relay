# RFC 023 · VS Code side preview

15 December 2026 · Local QA · [Installable VSIX](relay-diagrams-0.1.0.vsix) · [Extension guide](../../apps/vscode/README.md) · [Desktop observations](desktop.jsonl) · [Competing plugin](claim.jsonl)

## Try it

In VS Code desktop 1.150.0, use **Extensions: Install from VSIX…** and select the download above. Open [Shop](../../Examples/shop.md), put the cursor in the first fence and run **Relay: Open Side Preview**. Open Payments, then Retries and select Attempt. **Reveal source** selects the view declaration. Navigation alone leaves the cursor in the original fence. **Export SVG** in the panel targets the selected interior. The editor command **Relay: Export Diagram as SVG** uses the fence at the cursor and its poster. Both display the target before the file picker.

In the [mixed document](../../Examples/relay-walkthrough.md), change just the first send destination from `worker` to `worer`. Without saving, inspect Problems and click the panel message to reveal the identifier. The lightbulb offers the single verified replacement. Apply and undo. The standard **Markdown: Open Preview to the Side** command keeps the native sequence viewer.

## What runs where

The [host](../../apps/vscode/src/host.mjs) owns VS Code commands, editor revisions, diagnostic locations and the destination picker. The [local worker](../../apps/vscode/src/worker.mjs) calls the shared reader on unsaved Markdown. In the [panel](../../apps/vscode/src/panel.mjs), the precompiled bootstrap enhances trusted reader output. A nonce authorizes the bundled script. Only the extension's media directory is exposed to the panel. No workspace dependencies, remote renderer, native Markdown hook or document-provided commands are used.

The [message checks](../../apps/vscode/src/protocol.mjs) compare the session, operation, URI and document version. Source and export actions resolve the root, path, step or diagnostic index against the host result. A panel cannot choose a filesystem path. The host checks the target after both dialogs, uses half-open UTF-16 offsets and requires a local SVG destination. A code action reparses the proposal and checks the token again at invocation. For responsiveness the lightbulb skips documents over 131,072 code units and findings with more than 12 alternatives. The diagnostic remains visible.

## Observations

The [driver](driver/extension.cjs) operated only in a temporary workspace. Each [desktop run](desktop.mjs) installed the packaged build into separate empty user-data and extension directories, ran VS Code in Restricted Mode, closed the test desktop, uninstalled Relay and removed its profile. The local build targets 1.150.0 as both the minimum and the installed desktop version. The trial ran on macOS. The test driver and competing peer are excluded from the package.

| Case | Observed |
| --- | --- |
| Native preview | Three built-in flowcharts and the ordinary Mermaid sequence. With the [claiming peer](../../experiments/006/peer/extension.cjs), three peer-owned blocks and the native sequence. |
| Relay preview, either profile | Three figures, two players and readable sequence source. The four Shop figures shared one explorer and one active player. |
| Problems | An unsaved broken send selected `provder` at zero-based line 25, character 20. The quoted CRLF fixture containing an emoji selected the same token at line 5, character 17. An invalid nested path selected only the segment `retrz` at line 50, character 24. The Orders sibling still opened. Ambiguous repair was suppressed. The unique `worer` repair cleared Problems and undo restored the error. |
| Interaction | Navigating to Retries and choosing Attempt left the cursor at offset zero. Reveal selected `shop.payments.retry`. Switching dark to light and editing the worker label with Chromium offline preserved the selection. A text tab cleared the article. A second Shop file and a reopened panel started on the Shop poster. Diagram insertion undid in one edit. |
| Export | [Packaged command tests](../../tests/vscode.test.mjs) ran the bundled host and real compiler with a test editor and file picker. Preview Attempt and editor Shop exports matched the library SVG byte for byte. An edit during the picker prevented a stale write. |
| Negative controls | [Isolated mutations](negative.mjs) removed panel identity, operation identity, half-open fence boundaries, source-token verification and save-time validity separately. Each corresponding test failed. Restoring the original files passed all four tests. |

## Reproduce

Run from the repository root with Node 24, npm, zip and unzip. Run the two desktop checks sequentially. To use another desktop installation, set `RELAY_CODE` to its executable and `RELAY_CLI` to the matching command-line launcher.

```sh
npm ci
npm run build
node apps/vscode/build.mjs
node --test tests/vscode.test.mjs
node evidence/023/negative.mjs
node evidence/023/desktop.mjs
node evidence/023/desktop.mjs --claim
```

## Still open

The operating system file picker itself, Save As, live disable during playback, trusted and high-contrast profiles, host-level network blocking, other desktop versions and platforms, and the web-to-editor comparison remain for candidate QA. Chromium offline emulation leaves the extension host online. The VSIX is an unsigned local build. The [candidate](../../RFCs/024-candidate.md) needs a fresh package and matching evidence after shared package changes.
