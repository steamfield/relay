# RFC 005 — Markdown selection and offsets

Owner: research sub-agent · 2026-12-14 · [RFC](../../RFCs/005-markdown.md)

Decision to test: use host-native fence records and shared selection, preserving original text and verified UTF-16 maps. Stop when both adapters recover exact editable token positions on real and adversarial input, or document the smallest counterexample and keep edits disabled there. The comparison is a spike, not the production compiler.

## Decision after the range retest

Use the host parser, original source and a shared selector. Carry a **partial** UTF-16 range map. An exact single-line token can be edited when the source slice agrees and the document revision still matches. Keep structural indentation, synthetic spaces, ambiguous line endings and unverified offsets out of that edit path.

The [follow-up](../../experiments/005/ranges.mjs) reproduced both failures below. Remark kept the CRLF in the nested body. Both parsers expanded the leading tab into two remaining spaces. Normalizing body newlines, matching each content suffix to its original line and verifying every code unit recovered the following half-open ranges for `B` in both adapters.

| Input | UTF-16 span | Editor line, character (zero-based) |
| --- | --- | --- |
| Quoted list with CRLF and emoji | [48,49) | 2, 14 |
| List with partial tab | [38,39) | 2, 11 |
| Second copy of the quoted list | [126,127) | 8, 14 |
| Repeated token, nested quotes, blank line and no final newline | [50,51) | 3, 14 |

Run `node ranges.mjs` and `node selection.mjs` from `experiments/005` after installation. Compare with the [range report](ranges.json). The test reparses each edited document, checks the full UTF-8 result and checks every non-whitespace token of the three real documents. It rejects a split surrogate, synthetic indent, altered body, unclosed fence and cross-line edit. `BAD_MAP=1 node ranges.mjs` failed the nested remark assertion with a null range instead of [48,49). Restoring the mapping passed all eight edits. Full-block replacement still needs container-aware reconstruction and a reparse in 014.

The [selector check](../../experiments/005/selection.mjs) initially passed through an orphan `%%@owner`. Adding `owner`, `summary`, `rows` and `subtitle` fixed the incomplete command list. All 11 non-marker commands and near matches passed for both hosts in both modes. [Initial](initial.json) and [repeat](results.json) fixture outputs agree apart from timings. These comparisons settle the spike's representation choice. Real host behavior remains subject to the implementation checks below.

## Original experiment before the retest

**Provisional: share a fence record and selection policy, not a second Markdown parser.** Consume the host's native parse, original document, fence ordinal, language, normalized body, opening/closing span and a verified mapping from body UTF-16 offsets to original UTF-16 offsets. Preserve the host tree/tokens and replace only claimed blocks. Never locate a block by searching the whole document: identical fences are distinct. Disable edits and precise diagnostics when a mapping cannot be verified. Neither adapter in this spike establishes a safe general mapping, so the first run left the choice open. The prototype's substring mapping is exploratory, not verification suitable for production: repeated prefix text can be ambiguous and expanded tabs cannot be represented by a simple character match.

Affected consumers: 009 must substitute real compiler/renderer and host integrations; 014 needs document ordering and original spans; 018 needs host-specific preservation, selection and strict errors; 020 and editor hosts need revision and verified range ownership. A selected error rejects a strict build; interactive mode retains valid neighbors and shows an escaped diagnostic for the failed block. A recognized Relay command without the marker fails before either selection mode. Unrelated fences pass once; unsupported unmarked flowcharts warn and pass to the existing handler. These policies were modeled, not exercised through a real build or editor.

## Reproduce

From the repository root: `cd experiments/005 && npm ci && npm test`. Node v24.21.0, npm 11.19.0, macOS arm64; Chrome executable at the standard macOS application path, 1280×800 headless viewport. The lockfile pins remark-parse 11.0.0, unified 11.0.5, markdown-it 14.1.0, jsdom 26.1.0, DOMPurify 3.2.6, esbuild 0.25.5 and Playwright 1.52.0. Browser measurement reports an error if that local Chrome is unavailable; server checks still run. [Full machine-readable results](results.json) include source SHA-256 digests, serialized blocks, positions and measurements. This checkout has no Git metadata, so fixture digests identify the inputs; variants are literal strings in the runner, with CRLF, tilde fences, nesting, emoji, and tabs explicitly shown there. No source fixture is copied or modified.

The negative control `NEGATIVE_CONTROL=1 npm test` deliberately advances every mapped source offset by one UTF-16 unit; it fails the nested markdown-it token assertion (`'\r' !== 'B'`), recorded in [negative-control.txt](negative-control.txt). A subsequent ordinary `npm test` passed and regenerated results. This validates that assertion, not all mappings.

## Observations

| Input | remark | markdown-it | Both selection modes unless specified |
| --- | --- | --- | --- |
| Mixed article | 5 fences; 3 claimed, text and sequence passed | same | marker and plain agree |
| Platform | 3 claimed | same | marker and plain agree |
| Shop | 4 claimed | same | marker and plain agree |
| Missing marker before view | failure | failure | before selection |
| Version 2 | failure | failure | selected malformed marker |
| Longer literal fence containing apparent fence | outer text passed | same | inner fence not selected |
| Duplicate identical blocks | both claimed | same | two separate records |
| Unclosed selected tilde fence | failure | failure | body retained to EOF in parsed record |
| Sequence diagram | pass | pass | unrelated Mermaid |
| Unmarked `classDef` flowchart | warning in plain, pass in marker | same | simulated recognized unsupported syntax |
| Quote + list + CRLF + emoji | claim; prototype map unavailable | claim; prototype map obtained | no general edit guarantee |
| Tab-indented list | claim; map unavailable | claim; map unavailable | tab expansion needs a real mapper |

These rows compare adapters implemented here, not exhaustive parser compatibility. The exclusive failure observed is the **prototype mapping** for remark's nested case; it does not establish a remark parser defect. Remark provides node offsets; markdown-it supplies line ranges and requires original-text reconstruction. The closure detector and unsupported syntax recognizer are deliberately narrow and not production implementations.

The stand-in diagnostic uses the first `flowchart` token: mixed article UTF-16 range `[148,157)`, platform `[261,270)`, shop `[235,244)`; each is line 6, column 1, editor line 5, character 0. In the nested CRLF/emoji case, markdown-it maps `B` to UTF-16 offset 48, one-based line 3 column 15, editor line 2 character 14; replacing it with `Z` leaves all other source characters and UTF-8 bytes unchanged and preserves the coordinate. The serialized body and record are in results. Other mapped offsets have not been exhaustively verified.

On one run, cold Node import of the **combined adapter** and one tiny parse took 30.1 ms for remark and 27.6 ms for markdown-it; both imports load both parsers. Warm mixed parses took 0.59 and 0.12 ms. The combined minified browser bundle was 220,682 bytes; browser injection took 15.2 ms and first mixed parse 3.6 and 1.3 ms respectively. These are single local observations, not independent package sizes, production bundles, network timings, or benchmarks. At 2 MiB of plain text parsing took 106.3 and 19.8 ms; 50 small selected fences took 2.18 and 0.55 ms. The runner checks that 2 MiB + 1 byte and 51 selected fences exceed the proposed thresholds; it does not implement production limit enforcement or test 50 maximum-sized blocks together.

A simulated revision guard allowed only the newer of two delayed results to commit. DOMPurify preserved a representative generated SVG path and removed a script and an event handler; markdown-it with raw HTML disabled escaped document HTML. This is not an end-to-end site pipeline and does not establish that document-provided SVG is rejected: generated output must enter through a trusted separate path, with actual host sanitization tested. No document contents are logged outside synthetic examples.

## Remaining work and reopening

Verify full-block reconstruction with container prefixes, arbitrary indent levels and parser-specific normalizations through real host APIs. Run real strict builds, interactive error recovery, host sanitizers with hostile SVG/URLs, cancellation/teardown, browser cold imports separately and actual limit enforcement including 32 KiB per block. Reopen the provisional representation if a host cannot provide enough source structure to prove the map.
