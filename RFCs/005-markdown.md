# RFC 005 · Test Markdown selection and offsets

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [006](006-editor.md), [007](007-navigation.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/005` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P2, P6, P7, P8](../Product.md#what-ships) |

Find one way to select Markdown fences and recover exact source locations across a build, browser and editor. The same string can be prose, a literal code example or a real nested fence. Whole-document regex replacement would risk rewriting the wrong text.

## Result

[Both adapters](https://github.com/steamfield/relay/blob/research-archive/evidence/005/README.md) agreed on the claimed fixtures. A single offset delta failed on tab expansion and mixed line endings. The [range retest](https://github.com/steamfield/relay/blob/research-archive/evidence/005/ranges.json) recovered identical single-line token edits on the nested, tabbed, repeated and duplicate cases. Carry a partial map and require proof of each edit. [014](014-documents.md) owns full-fence replacement. [018](018-publish.md) and [020](020-reader.md) own real host and sanitizer tests.

## Experiment

- [x] Feed [the mixed document](../Examples/relay-walkthrough.md), [platform](../Examples/platform.md) and [shop](../Examples/shop.md) to a remark-compatible syntax tree and a token-based Markdown adapter. Run with a stand-in compiler that echoes body ranges and returns a known diagnostic at a specified token.
- [x] Normalize backtick and tilde fences, list indentation, nested quotes and CRLF. Map offsets through tabs and non-BMP characters into one-based diagnostics and zero-based editor UTF-16 ranges. Round-trip a one-token edit and compare every other byte.
- [x] Exercise marker-only and plain-flowchart selection. Include a missing marker before `%%@view`, malformed versions, literal fences within longer fences, duplicated identical blocks, an unclosed selected fence and an unrelated sequence. Compare claim, pass-through, warning and failure.
- [x] Measure combined adapter startup, 2 MiB text and 50 small fences separately. Simulate a stale result and check a sample SVG through a sanitizer. These [limited probes](https://github.com/steamfield/relay/blob/research-archive/evidence/005/README.md#remaining-work-and-reopening) leave production limits, real host sanitization and cancellation to 018 and 020.

## Decision

Choose the smallest common representation that preserves enclosing Markdown and exact spans. Prefer sharing selection logic over forcing every host to use a second full parser. If a host loses source coordinates, require the original text and a verified line map before enabling edits.

**Exit evidence.** Supply a host-by-input table, offsets before and after edits, serialized block examples and failures exclusive to one parser. Include the strict build and interactive recovery policies.

Record the decision and checks in `evidence/005/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
