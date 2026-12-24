# RFC 023 · Package the VS Code extension

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 9

| Scheduling | Agreement |
| --- | --- |
| Requires | [020](020-reader.md) |
| Can run alongside | [021](021-read.md), [022](022-playground.md) |
| Directly unblocks | [024](024-candidate.md) |
| Owns | `apps/vscode` |
| Product plans | [06c](../Plans/03-motion/apps/06c-vscode.md) · [P7, P8, P10, P11](../Product.md#what-ships) |

Deliver an installable desktop VSIX under `apps/vscode`. Use the [dedicated side panel](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md). Share the reader, normalized block ranges and export rules with the web app. Use the documented fixtures as expected output while the web surfaces develop.

## Validation for authors and agents

- [ ] Map diagnostics and related declarations into the Problems panel. Verify code actions against the current document and revision. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Extension boundary

- [ ] Register **Relay: Open Side Preview**. Load the reader and local assets in a restricted webview. Ship no native Markdown renderer hook. Keep the sequence source visible in the panel and demonstrate its normal rendering in standard preview. Replay the claiming peer from 006.
- [ ] Compile unsaved buffers. Associate diagnostics, render results and source jumps with URI, version, panel generation and block. Reject a stale action even on a reopened panel at the same document version. Convert positions to UTF-16 exactly once. Invalidate stale messages on edit, Save As, tab switch and close. Dispose subscriptions, scheduled work and mounts on deactivation.
- [ ] Provide Insert Relay Diagram with normal undo, explicit reveal of the current declaration, and SVG export for the selected path and settled outcome via a user-chosen destination. Moving through an outline must leave the source cursor alone. Test [command origin](../Apps.md#walkthrough-for-acceptance) with the editor on Shop and the preview on Retries. Confirm path and selected step, then revalidate the revision at save time.
- [ ] Bundle local dependencies. Validate the operation and identity of panel messages. Reject arbitrary file paths and commands. Declare only the Workspace Trust behavior demonstrated in clean profiles. Check offline use and editor themes.

## Acceptance

Run [the editor matrix](../Plans/03-motion/apps/06c-vscode.md) against minimum and current supported desktop profiles. Verify one owner per block, the unmodified sequence, a broken unsaved send and its repair, two identical files, nested exports and removal of the extension. Compare the export to the library fixture without waiting for the browser UI.

**Exit evidence.** Keep the local VSIX, version matrix, Problems ranges and install/remove results. The candidate integration verifies the final web-to-editor round trip.

Record the decision and checks in `evidence/023/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
