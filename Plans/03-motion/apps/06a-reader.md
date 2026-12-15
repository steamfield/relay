# 06a · Read a complete Markdown document

**The shared reader joins the publisher and explorer in [020](../../../RFCs/020-reader.md).** Build Read, Playground and the extension in parallel after that handoff. Deliver P8 as an embeddable reader and the Read view of the web app. A developer can open an existing README and read the diagrams in context. Follow [Apps](../../../Apps.md) and [Architecture](../../../Architecture.md).

## Work

- [ ] Read the [platform](../../../Examples/platform.md) as a connected set at one article location. Keep each original source range available. Check no-script order and an invalid branch beside a working sibling. Verify the integrated journey in [06d](../06d-nested-diagrams.md).
- [ ] Parse a document into Markdown nodes with original positions. Share the fence selection rules with remark. Preserve headings, prose, nested lists, quotes, tables, literal code and links. Distinguish examples inside longer fences from an actual diagram.
- [ ] Implement the document API, scoped styles and independent figure lifecycles. Resolve duplicate node IDs and identical diagrams by document revision and block identity. Render prose immediately and give every pending block a place in reading order.
- [ ] Add Open Markdown, paste and drag-and-drop to the browser reader. Keep the current document on cancel, decode error or limit failure. Explain what the reader supports when no diagram is present.
- [ ] Render each valid diagram inline. Show the exact failing source and line for an invalid story. Leave unsupported unmarked Mermaid visible as source in standalone mode. Give each diagram a source disclosure and a stable block reference for the editor.
- [ ] Bundle all required assets. Treat document text and links as untrusted. Check that importing a document never triggers a fetch, executes document content or follows a relative path into the user's filesystem.

## Proof

Open [the fixture](../../../Examples/relay-walkthrough.md). Compare the article order, every label, the motionless first graph, the waiting mailer poster, the independent recorded-delivery figure, the literal event and the unrelated sequence. Select Retry and verify the second player's state stays unchanged. Print the full article.

Replace `provider` only in one send with an unknown ID. The middle block shows a line-level repair, while both neighboring diagrams and trailing prose remain readable. Try a four-backtick example, tilde fence, nested quote, CRLF, non-ASCII text, unclosed fence, duplicate blocks, empty and oversized files, unsafe links, delayed rendering and document replacement. Remove isolation in a test build to show that the damaged middle block can fail the test, then restore it.

**Exit.** The reader works in its own page and inside a second host with no shared global state. No input reaches a network endpoint. Record keyboard, mobile, print and screen-reader results. Join [06b](06b-playground.md) and [06c](06c-vscode.md) for [candidate assembly](../../../RFCs/024-candidate.md).
