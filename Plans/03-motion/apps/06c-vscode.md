# 06c · Preview Markdown in VS Code

**Start after [020](../../../RFCs/020-reader.md).** The extension can proceed alongside the web app. Deliver P10 as a locally installable desktop extension. Follow the coexistence decision recorded in [02](../../02-static/02-feasibility.md). A user must be able to open a Markdown file with ordinary Mermaid and Relay side by side.

## Work

- [ ] Preview the [shop](../../../Examples/shop.md) with unsaved changes. Reveal the current declaration on request, export the active view from the preview and the cursor’s fence from the editor and report a broken path at the offending segment. Verify navigation does not move the editor cursor. Verify the integrated journey in [06d](../06d-nested-diagrams.md).
- [ ] Register **Relay: Open Side Preview**. Use the bundled reader in a [local webview](https://code.visualstudio.com/api/extension-guides/webview) beside the active buffer. Leave the standard Markdown preview and its Mermaid handlers untouched. Explain the command and ordinary Mermaid fallback in onboarding.
- [ ] Replay the [competing-extension case](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md) in a disposable profile. Verify the panel still shows all Relay figures. Reopen on the same URI and version while the previous panel has work in flight. Reject old results by panel generation. Repeat after Save As and when switching between equal-version files.
- [ ] Compile the in-memory document on open and edit. Map diagnostics to VS Code ranges, including quote prefixes, tabs, Unicode and unsaved files. Open a source range from a preview error. Scope results to document URI, version, panel and block. Dispose of listeners, diagnostics and player state on closure, replacement and deactivation.
- [ ] Add insertion with undo and export of the current diagram via a save dialog. Respect the workspace trust declaration, editor theme and reduced motion. Bundle assets and compiler. Block arbitrary webview actions and document-provided scripts or links to commands.
- [ ] Package a [VSIX](https://code.visualstudio.com/api/working-with-extensions/publishing-extension). Test the declared minimum desktop release and latest stable at implementation time in clean profiles with built-in Mermaid enabled.

## Proof

Open [the mixed document](../../../Examples/relay-walkthrough.md) from disk. Confirm three Relay figures with one controller per story and an escaped sequence source in the Relay panel. In the standard preview verify the three Mermaid flowcharts and the sequence still render with the bundled extension and no competing plugin. Repeat the Relay panel test with the claiming peer enabled.

Break a send in the unsaved buffer. Inspect the exact Problems entry, jump to its line, repair and undo. Switch between two identical files, split the view, change themes, save as a new name, close tabs and reopen. Compare a chosen export with the library fixture now and with Playground in [024](../../../RFCs/024-candidate.md). Try Restricted Mode, a narrow pane, a host-level network block with an empty cache and a second Markdown extension. Uninstall Relay and verify that the original Markdown remains readable in the native viewer.

**Exit.** Provide the VSIX for the R5 walkthrough on the frozen build in [026](../../../RFCs/026-pilot.md). Capture the version matrix, coexistence result and unsupported cases. Continue to [06d](../06d-nested-diagrams.md) before the release review.
