# RFC 014 · Resolve Markdown blocks and view trees

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 4

| Scheduling | Agreement |
| --- | --- |
| Requires | [010](010-foundation.md) |
| Can run alongside | [011](011-source.md), [012](012-story.md), [013](013-geometry.md), [015](015-payload.md), [016](016-render.md), [017](017-player.md) |
| Directly unblocks | [018](018-publish.md), [019](019-explorer.md) |
| Owns | `src/markdown/blocks and src/markdown/views` |
| Product plans | [06](../Plans/03-motion/06-publishing.md), [06d](../Plans/03-motion/06d-nested-diagrams.md) · [P2, P7, P8, P11](../Product.md#what-ships) |

Own structural Markdown selection and document-local identities in `src/markdown`. Take host block tokens plus the source text. A supplied block compiler returns positioned diagnostics, any independently recognizable view declaration and resolved graph metadata only on success. Use foundation samples until the real compiler is connected.

## Document algorithm

- [ ] Extract real sibling fences with their parent, original delimiters, indentation and body-to-source map. Apply [selection rules](../Language.md#selecting-markdown-blocks) before fallback. Detect known commands missing their marker in either mode. Preserve unclaimed blocks exactly. Check [keyword fallback](../Language.md#supported-graph-language) with a plain graph and its marked twin. Never drop a connection because an upstream parser returned an empty result.
- [ ] Port the [partial range map](https://github.com/steamfield/relay/blob/research-archive/evidence/005/README.md) and verify the source slice before every token edit. Retain CRLF, quote and list prefixes separately. Reject edits into synthetic indentation, across a split surrogate or with stale revision or unmatched text. Rebuild multiline edits with original prefixes and delimiters, reparse and check that the intended block changed and all neighboring bytes survived. If this cannot be proven, preserve the document and expose the source for repair.
- [ ] Group adjacent `%%@view` declarations in source order. A new root, parent change or intervening content ends a run. Resolve each child against its immediate parent. Index by document revision, root block and path. Never bind unrelated repetitions of the same label.
- [ ] Classify direct outside neighbors by ID using the [view contract](../Language.md#view-declarations). Keep boundary links in the explanation while excluding boundary parts from child counts and destinations. Build the outline and path from one resolved structure. Port the [scanner comparison](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#scanner-comparison). Stop before grouping a block with two explicit declarations of `db`. Show both locations with `E_CONFLICT`. Giving the new cache a fresh ID restores seven internal parts. A single declaration of `bank[Bank file]` in Retries still refers to the parent’s provider. Test a nonblocking hint when an explicit child label differs from the parent’s boundary label. Include valid abbreviations and renames in the study. Never change identity by matching labels.
- [ ] Repeat [009’s combined-document and broken-child tests](009-proof.md#first-integration-checks). Keep the root and valid siblings when a failed child retains a reliable declaration. Exclude its descendants from navigation and associate them with that failure. Never infer membership through an ambiguous declaration. Key every lookup by revision, root block and path.
- [ ] Report offending ranges without suppressing valid sibling results. Provide ordered diagnostics and intact text to the caller. Leave strict build versus interactive recovery to the host.

## Acceptance

Exercise [mixed Markdown](../Examples/relay-walkthrough.md), both nested documents and repeated roots separated by prose. Assert the exact body, surrounding bytes, outline, boundary set and repaired line position through nested quotes, literal examples, CRLF, tabs and Unicode. Simulate a missing parent, invalid middle view and duplicate destination. Test document size and fence budgets before layout.

**Exit evidence.** Provide normalized document fixtures, round-trip range tests and equivalent results from both host token adapters. Verify a label-only change retains identity while deleting a parent disconnects its destinations.

Record the decision and checks in `evidence/014/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
