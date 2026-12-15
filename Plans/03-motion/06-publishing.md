# 06 · Publish from Markdown and plain JavaScript

**Static publication can run alongside [05](05-playback.md).** Use [014](../../RFCs/014-documents.md) for block resolution, [018](../../RFCs/018-publish.md) for static output and [020](../../RFCs/020-reader.md) to connect the interactive entries. Make the same source work on an existing docs site, an HTML page and the future [reader and authoring tools](../../Apps.md).

## Work

- [ ] Resolve [adjacent views](../../Language.md#view-declarations) once for every document entry point. Validate each ancestor, classify boundary nodes, derive counts and prepare one ordered set of titled figures per root. Show every map and transcript in print, on failed enhancement and without scripts. Preserve per-fence ranges for editing and diagnostics. Test duplicate roots in separate runs and prose separating a detached child. Expose one shared navigator model with active path and per-view selection to the apps. The [explorer](../../RFCs/019-explorer.md) owns `mountExplorer`. [06d](06d-nested-diagrams.md) verifies it across hosts.

- [ ] Package independent ESM entries and types for the compiler, browser player and remark transform. Include an external stylesheet. Verify that importing the core in Node reads no browser globals and the precompiled browser entry imports no compiler.
- [ ] Process fenced code nodes through the Markdown syntax tree before existing Mermaid handling. Default to marker-only selection. Add the explicit plain-flowchart option. Confirm rounded nodes and dotted edges render. Leave an unsupported unmarked graph for Mermaid with a warning. An unsupported marked story must fail. Map file offsets through quoted and indented Markdown.
- [ ] Provide consumers that build a static article with two animated figures, a plain graph, a native Mermaid diagram outside the subset and an unrelated code block. Provide a separate plain HTML example using the JS entry. Use a single source for each fixture. Demonstrate manual and host-configured visible autoplay, with loop independent of autoplay. Test the light and dark SVG exports with accompanying prose.
- [ ] Extract shared fence selection and position mapping. Use [the mixed file](../../Examples/relay-walkthrough.md) for a build and document-reader contract. Keep file handling and interactive editing in the following app plans.
- [ ] Implement safe source handling, versioned payload validation, scoped styles and IDs, context-aware escaping and static restore on runtime failure. Verify the host's raw HTML policy remains unchanged.

## Proof

Build real documents with duplicate source blocks, blank or malformed marked input, unsupported versions, unknown options, inert markup-like text and long labels. Verify the selected failures include the original file position and a correction. In both selection modes, delete the version marker and then misspell it on a complete story. Expect a positioned error at the first recognized orphan command. Verify that ordinary comments and unrelated prefixes pass unchanged in marker-only mode. A build must never succeed with a discarded story. Compare output semantics from direct JS, transformed Markdown and a standalone SVG opened without remote resources.

Start with scripts blocked. Then allow enhancement, force a bad payload, remove and reinsert the figure, and navigate away and back. Assert the complete readable result at each point. Preserve the original Markdown when disabling the adapter. Verify rejected marked input and successful pass-through of unrelated Mermaid on a real site.

**Exit.** P2, P6 and build-time P7 pass on packaged consumers. Record cold and warm compilation, the browser import graph and compressed sizes. Continue to [06a](apps/06a-reader.md). Use the 06b exercise in the frozen [pilot](../../RFCs/026-pilot.md).
