# RFC 003 · Grammar experiment

RFC [003](../../RFCs/003-grammar.md) · Responsible: Codex research agent · 2026-12-14

## Decision and stopping condition recorded before execution

Compare a bounded scanner with the maintained Mermaid flowchart parser. Use the maintained parser as the implementation only if its normalized output preserves required fields and original source ranges, and its compiler-facing entry works without a DOM. Stop the machine spike after the source corpus, positioned adversarial cases, route checks, cold probes and one injected graph defect have run on the two pinned Mermaid releases. Limit the spike to one implementation and one investigation pass for mismatches. Keep author evidence pending.

## Recommendation

Use a small Node-native scanner for graph syntax, Relay commands and positioned diagnostics. Keep pinned Mermaid releases as development oracles. The scanner matched both versions on all 15 reference flowcharts and provides original spans directly. Mermaid's public parse result contains the diagram type and config. Accessing graph records required the deprecated mermaidAPI path, its flowchart database exposed no source-range fields, and both versions failed on the platform example without a DOM. The separately packaged @mermaid-js/parser entries exercised here (1.2.1 and 2.0.1) returned “Unknown diagram type: flowchart.”

Use the scanner's graph projection for the RFC 009 proof and the source range contract when designing RFC 011. RFC 012 should consume authored edge weight as an alignment preference for stories and derive heavy ink from active holds. RFC 014 still owns Markdown selection and view resolution. The keyword retest below settles the technical ID decision. [008](../../RFCs/008-readers.md) retains the author study as a prerequisite for 010.

## Machine observations

- Both releases matched on direction, node IDs, titles and shapes, group IDs, titles and membership, and the full ordered edge sequence including endpoints, labels, line style and weight. Default bare shapes were projected to rectangles, TD to TB, and group membership and node order were compared by ID. Edge order was retained.
- Each release also matched its own projection before and after masking standalone known Relay commands with spaces. Line breaks and source offsets were preserved. The corpus includes all four Shop fences, all three platform fences, stories A–C, the three walkthrough flowcharts and both checkout forms. Both releases recognized the walkthrough sequence fence unchanged. The checkout retry inserts the exact documented text fence immediately before the saved step. The results record document and extracted-fence SHA-256 values, source lines and the derivation's insertion source.
- In the [initial run](initial.json), seven additional inputs per release matched, including quoted brackets with tabs, CRLF and Unicode, padded labels, opposite directions and a group member referenced from outside. Four further inputs per release produced the keyword discrepancy below. The range checks index the original string using UTF-16 offsets and one-based line and column values with exclusive ends. Columns count code units, including a tab as one.
- The 16 route cases cover added, removed and moved explicit thickness, reordered branches, a longer failure path, joins, dotted links, cycles, disconnected graphs, a marker-only graph, and stories with and without holds. Unmarked branches stayed neutral even when one path grew longer. Reordering branches preserved the explicit emphasized edge. A story with a thick link kept it at resting weight and supplied no hold until an owner action. The release removed that hold.
- The 16 positioned diagnostic cases distinguish a valid Mermaid style rule and multi-edge from a malformed selected label. Both Mermaid versions accept the style rule and multi-edge. Relay gives a positioned unsupported diagnostic for each. Both versions also accept the malformed init fixture, which Relay diagnoses at the forbidden configuration directive. An upstream acceptance result alone cannot classify Relay input.

### First errors

| Fixture | Scanner | Mermaid 11 and 12 |
| --- | --- | --- |
| Unclosed node label | E_SYNTAX at L2:C4–15. Close the label with ]. | Parser reports line 5, with location spanning lines 2–5 and a list of expected tokens. |
| Stale send ID after CRLF and Unicode | E_REFERENCE at L5:C10–15 on the stale ID. Lists the graph's IDs. | Both parse the graph and treat the command as a comment. |
| Unknown Relay version | E_UNSUPPORTED at L3:C11–13 on 42. Suggests version 1. | Both parse the graph and treat the marker as a comment. |
| Valid Mermaid style rule | E_UNSUPPORTED at L3:C1–19. Suggests removing the rule or using Mermaid. | Both accept the rule. |

### Spec discrepancies and decisions

### Keyword retest

Both pinned releases agreed across [14 spellings in six positions](keywords.json). The columns in each result string are labeled source, labeled target, bare source, bare target, group ID and quoted node label. `o` means accepted, `x` means rejected and `-` means a successful parse with no nodes. The new test failed on `style[Name] --> n` before the scanner change. The restored weight control and full reference comparison passed after it.

| Exact spellings | Observed behavior in both versions | v1 rule |
| --- | --- | --- |
| `style`, `linkStyle`, `class`, `classDef` | All four node positions failed. Group and quoted label worked. | Exclude node IDs only. |
| `interpolate` | Only the quoted label worked. | Exclude node and group IDs. |
| `click`, `call`, `href` | Labeled nodes worked. Bare references failed or lost the graph. `click --> n` returned zero nodes and zero edges. | Exclude node IDs so authors can always refer to a declaration later. |
| `default` | Group failed. All node positions worked. | Exclude group ID only. |
| `Style`, `Class`, `classdef`, `linkstyle`, `styleNode` | All six positions worked. | Keep spelling case-sensitive. |

Keep ordinary labels. Both oracles accepted the nine spellings as quoted labels with `_id` appended to the identifier, including a second bare use of the renamed node. Give a positioned `E_UNSUPPORTED` result on selected input. Unmarked plain opt-in keeps the original source for fallback. Reopen when either pinned release changes behavior.

Both Mermaid versions accept a connector without surrounding whitespace. The scanner gives E_SYNTAX because Language.md requires the whitespace in selected input. The reader's classification for unmarked plain flowcharts and fallback is still a host-level check. Both oracles accept the test's bad init payload, but a scanner or host must still recognize the directive and avoid interpreting it as an ordinary comment.

## Size and timing

The following figures describe the [first run](initial.json) before the ID change. The [retest](results.json) records its own samples. Fresh Node processes on arm64 macOS using Node 24.21.0 and npm 11.19.0. No browser viewport was involved. Five samples per candidate used the first platform fence, including Relay comments. The cold total includes fixture import and candidate setup through completion of the first parse, excluding process launch. Mermaid parse includes graph projection and runs with jsdom. The numbers describe this test machine and local package install.

| Candidate | Size | Median first parse | Median cold total |
| --- | --- | ---: | ---: |
| Scanner | 19.8 KiB source, zero external parser dependencies | 1.36 ms | 6.60 ms |
| Mermaid 11.16.1 | 83.0 MiB installed package directory | 21.11 ms | 249.90 ms |
| Mermaid 12.4.1 | 145.2 MiB installed package directory | 22.43 ms | 266.47 ms |

Package directory measurements exclude hoisted dependencies. The shared lockfile installed 162 entries and used 321.3 MiB total, including the 4.3 MiB jsdom 26.1.0 directory. These figures are disk use, excluding browser bundle size. The no-DOM probe produced “DOMPurify.addHook is not a function” for each Mermaid release.

## Reproduce

Run from the project root. This workspace has no Git metadata. Evidence ties to the source digests in [results.json](results.json) and the exact isolated [lockfile](../../experiments/003/package-lock.json).

~~~sh
cd experiments/003
npm ci --no-audit --no-fund
node keywords.mjs > ../../evidence/003/keywords.json
node negative.mjs > ../../evidence/003/negative-control.json
npm run --silent check > ../../evidence/003/results.json
~~~

[The negative control](negative-control.json) temporarily records thick links as normal in the scanner. The explicit-fork expectation and both platform-oracle comparisons failed with exit 1. The control restored the original scanner, verified its digest, and the subsequent full run passed with that same digest. Run the control sequentially with the normal check. The valid and invalid inputs and derivations are in [corpus.mjs](../../experiments/003/corpus.mjs). [run.mjs](../../experiments/003/run.mjs) records normalized graphs, diagnostic ranges, oracle outcomes and raw timing samples.

## Evidence still open

- The [paper task](../../experiments/003/author-task.md) is ready. No author sessions were conducted. Refusal, two-hop answer, hold, interior and label rename still need three anonymized observations and the prefix comparison. Revise and repeat a rule if two authors stumble on it.
- The spike covers the enumerated corpus, first diagnostics and route semantics. Still untested are Unicode normalization and combining-mark boundaries, the full ID and label grammar across token positions, exhaustive limit boundaries, every unsupported Mermaid family and feature, and multiple interacting faults. The scanner's subset recognizers and plain-text policy need broader coverage before production use.
- Host fences, missing-marker selection and pass-through behavior, document-level view resolution, rendered Mermaid fidelity, timing and playback, layout alignment, and visual heavy ink and lock rendering were outside this machine run.
- Reopen the parser choice if a maintained Node entry returns flowchart records with original spans or the agreed v1 subset grows enough that the scanner fails compatibility or maintenance checks. Repeat the machine comparison for any syntax change.

## Cross-parser cases

The independent review compared the [003 scanner](../../experiments/003/scanner.mjs) and both [development oracles](../../experiments/003/oracle.mjs) using `flowchart LR` followed by the statement below. Group probes contain one member `a` and a closing `end`. Compare parsed text as well as acceptance.

| Statement | Spike scanner | Mermaid 11.16.1 | Mermaid 12.4.1 |
| --- | --- | --- | --- |
| `a-->b` | Syntax error | Accept | Accept |
| `a[team@dev] --> n` or `a -->\|team@dev\| n` | Accept | Reject | Accept |
| `subgraph s[team@dev]` | Accept | Reject | Accept |
| `subgraph s[App (US)]` | Accept | Reject | Reject |
| `subgraph s["App (US)"]` | Keeps quotes | Removes quotes | Removes quotes |
| `a["team@dev"] --> n` | Accept | Accept | Accept |

The original comparison covers its fixtures only. The [draft language](../../Language.md#supported-graph-language) narrows graph labels and gives unmarked hosts a fallback. The experiment still exposes the old behavior. Verify the differences in 009, ratify the policy in 010 and implement in 011 and 014. Revisit quoted group and edge forms if an author needs them.
