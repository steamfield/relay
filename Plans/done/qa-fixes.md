# Plan: Fix the six manual QA issues

Done on 30 December 2026.

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.4.1/shared/scripts/plan_graph.py
Started: 2026-12-30. Timebox: none. Landing branch: deliver/qa-fixes.
Gate: `timeout -k 15s 65m rr gate` once after fixes per AGENTS.md. Filtered tests: `timeout -k 15s 65m rr cli-unit tests/check.test.ts` or `timeout -k 15s 65m rr t tests/preview-page.test.mjs`. Typecheck: `npm run check` and `npm --prefix apps/cli run typecheck`.
Runner: rr 0.31.4.
Worktree setup: `npm ci --no-audit --no-fund && npm --prefix apps/cli ci --no-audit --no-fund && npm run build:cli`.

## Spec

People and agents can identify the diagram they are changing or exporting, understand what CLI commands produced and inspect incoming edits before resolving a conflict. Covers steamfield/relay issues #1 through #6.
No npm release, new library exports, changes to file access, automatic cleanup of drawings or merging drafts.

## Contracts (scaffold commit)

Existing modules only. The scaffold owns docs/command.md, Apps.md and the regression tests. The check and sheet commands report invocation outcomes separately from document validity. A command that cannot run keeps its existing error envelope. All changes use existing file readers, paths and revision checks.

## Phases

### Phase 1: Make authoring results explicit
Scaffold: 2771fc41d7dd9ab4ba7a239007b4b658067c00b7
Tag: qa-fixes-phase-1

Demo: check a warning with and without --strict, request PNGs, rename an unnamed part, export two diagrams and compare a disk edit in preview.
Test cases:
- Both rename interfaces explain unnamed paths, repeated names list lines, failures preserve files.
- Clean, warning and invalid checks report the exit decision for single files, stdin and folders. Only selections without recognized diagrams or other failures get the extra reason.
- A request for PNGs that writes none names the failure, keeps the page and any old image. HTML only and successful PNGs keep working.
- SVG exports of two diagrams with the same path show their lines and matching filename and content. Unique paths retain existing names.
- Disk inspection leaves both versions intact, shows later changes, dismisses safely and keeps saving blocked until a choice. Both conflict choices keep existing semantics.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/core/choose-part.ts, apps/cli/src/core/rename.ts, apps/cli/src/mcp/rename.ts | apps/cli/src/core/edits.ts | apps/cli/tests/rename.test.ts, apps/cli/tests/mcp.test.ts, apps/cli/tests/edits.test.ts, apps/cli/tests/mcp-edits.test.ts | opus | merged | t3/lane-one-a-implementation | Both callers explain paths |
| b | M | apps/cli/src/core/check.ts, apps/cli/src/core/check-many.ts, apps/cli/src/core/sheet.ts | apps/cli/src/services/output.ts | apps/cli/tests/check.test.ts, apps/cli/tests/check-many.test.ts, apps/cli/tests/ordinary.test.ts, apps/cli/tests/sheet.test.ts | opus | merged | t3/lane-1b-regression-tests | CLI outcomes agree |
| c | M | apps/web/preview/index.html, apps/web/preview/style.css, apps/web/preview/app.mjs | apps/web/preview/document.mjs | tests/preview-page.test.mjs | opus | merged | t3/execute-lane-one-c | Inspect disk changes |

#### Lane a brief

- Goal and interface. Fix #1 in CLI and MCP rename by sharing recovery advice in choose-part.ts. Use the compiled document to show actual paths. For missing paths show how to use diagram.<id> when appropriate, even for a bare ID. When paths repeat give their starting lines and appropriate --line or line guidance.
- Keep choosePart unchanged for add and extract. Provide a separate shared rename repair. On a missing path, prefer a document error and its repair when present, otherwise explain missing mermaid fences for prose. Suggest qualified bare IDs only for actual parts. List available paths for unknown IDs. Use spelledPath for encoded names and show every applicable path and line.
- Keep exact valid selections, existing error codes, invalid Unicode sanitization, missing-ID and ambiguity handling. No new selector syntax. No file writes on failures. Existing text checks keep line N.
- Mutations. Generic shop.orders advice only, or suppress repeated lines.
- Done when rename, mcp, edits and mcp-edits tests pass with rr cli-unit.

#### Lane b brief

- Goal and interface. For #4 add boolean passed on completed check JSON from both check and checkMany, exactly matching exit 0 including --strict, without changing valid, ok, errors or nested entries. For #5 add a message to report and describeMany once when no recognized diagram and no other errors. Keep per-file output compact and distinguish an ordinary warning from no recognized diagram.
- For #2 sheet --png with zero pictures returns exit 1. Add passed to sheet matching exit 0. Add pngRequested boolean and a pngMessage on that failure to JSON and print the warning in text. Keep diagnostics and index.html and explain existing PNGs were left unchanged. No directory sweep. Leave HTML-only, partial and browser failures alone.
- Mutations. Derive passed from valid alone, classify warning-only as prose, or return 0 when --png yields nothing.
- Done when check, check-many, ordinary and sheet tests pass with rr cli-unit.
- Review: lane for the public CLI JSON contract.

#### Inline work

- For #3 derive the export label and filename in selected, actions and exportStill from the selected view's fence line when paths repeat across the current document. Use diagram · line N and diagram-line-N-poster-light-wide.svg. Include all download sizes, keep unique paths and actual scenes unchanged. Never rename paths for links or edits.
- Run rr t tests/playground-canvas.test.mjs.

#### Lane c brief

- For #6 preview conflict bar explains Keep mine overwrites disk on next save and Take the file's immediately discards draft. Offer View disk version with read-only plain text and Close. No HTML interpretation. Use conflict.markdown, refresh on new conflicts including 409 and stream, clear on resolution or switch. Use a bounded scrolling dialog outside the alert. Dismiss on automatic resolution and on read failure. Hide or disable inspection while unavailable and restore on the next conflict. No revision logic changes. Keep phone layout usable.
- Mutations. Leave an old version open or show the editor draft instead of disk.
- Done when preview-page tests pass via rr t.

## Log

Base c49e254e. Reviewed the six issues with ce:devils-advocate before planning. The owner controls merging and pushing.

The critique caught the shared selector, invalid and missing views, unsafe suggestions, the sheet exit decision and a stale viewer. These are in the contracts and tests. The small SVG change runs inline. Check and sheet share the outcome policy and one contract review. The scaffold keeps the tests read-only for all three lanes, as the plan graph requires.

The CLI contract review found no issues. Sheet reports passed as well as pngRequested. Manual SVG checks matched the downloaded files to their opening lines in both layouts.

Both rename callers use shared advice. Keep the selector unchanged for add and extract.

Preview disables disk inspection while unavailable and clears the dialog on resolution. Empty files get an explicit label.

A single matching ID can still require a line if its diagram path repeats. Both CLI and MCP now say so, with tests that failed without that instruction.

Final review identified an ordinary warning hiding good rename suggestions, unnecessary line advice when a line was supplied and a gap in preview coverage after a save conflict. Fixed all three. Inspected saves in preview at desktop and phone widths and checked check, sheet, rename and MCP against sample files.

The fix review confirmed all three changes. The gate then exposed a timing bug in Playground. Repairing a label after Add had already opened its child selected the parent for export. Keeping the child path and fence through the invalid edit fixes both timings. Verified by hand and with separate cases before and after the redraw.

## Follow-ups

None.
