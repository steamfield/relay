# RFC 003 · Test the source language and parser

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [004](004-time.md), [005](005-markdown.md), [006](006-editor.md), [007](007-navigation.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/003` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P1, P2, P3, P7](../Product.md#what-ships) |

Decide how much of the [language](../Language.md) Relay must parse itself. A small scanner gives precise edits but creates a compatibility obligation. A maintained parser earns its cost only if it exposes the graph and original source ranges without forcing a browser into the compiler.

## Result

Use a bounded scanner with original UTF-16 ranges. Both [Mermaid oracles](https://github.com/steamfield/relay/blob/research-archive/evidence/003/README.md) needed a DOM on the platform input and exposed no graph spans. Keep them in development checks. Apply the [portable ID rules](../Language.md#supported-graph-language) to graph identifiers. [008](008-readers.md) owns the [three author sessions](https://github.com/steamfield/relay/blob/research-archive/experiments/003/author-task.md) before 010 can accept the language.

## Experiment

- [x] Compare a bounded scanner for the documented subset with a maintained parsing option. Use Mermaid 11.16.1 and 12.4.1 as development oracles. Strip only standalone Relay commands and compare IDs, labels, shapes, groups, ordered edges, weight and line style. Keep the original text for offsets.
- [x] Exercise [the platform](../Examples/platform.md), [the shop](../Examples/shop.md), every [scenario](../Scenarios.md) and the checkout retry. Test CRLF, quoted labels, tabs, Unicode, malformed directives, invalid kinds, stale IDs and unknown versions. Separate unsupported valid syntax from malformed selected input.
- [x] Check whether adding or removing `==>` changes the intended route only. Reorder equivalent branches and make the failure path longer. A static unmarked branch stays neutral. A story edge cannot imply ownership without a hold.
- [x] Supply the annotated and unprefixed paper tasks and answer key to [008](008-readers.md). Include a refusal, two-hop answer, owner, new interior and label rename. Record what a plain viewer can preserve. Run the human comparison in 008 before accepting the language in 010.

## Decision

Prefer the narrowest strategy that preserves spans, deterministic output and the advertised grammar. Record dependency size, cold parse time and first error quality. If two authors stumble on one rule, revise that proposal and repeat the task before accepting it. A syntax change requires updated examples and renewed compatibility checks.

**Exit evidence.** Supply the valid/invalid corpus, positioned diagnostic examples, parser comparison and author exercise. The technical result can feed 009 while 008 collects the anonymized observations. Leave untested input classes explicit.

Record the decision and checks in `evidence/003/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
