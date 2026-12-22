# NOT SIGNED OFF

Hold RFC 024. A pending file open can silently throw away a valid edit. This review covers Phase 5 agent QA only. It does not satisfy RFC 008 or 026, a designer and engineer review, or owner acceptance.

## Findings in priority order

### Blocker · A file replacement can discard typing without consent

1. Open Read on Receipt delivery. Choose Edit diagram below the delayed delivery. Leave the editor clean.
2. Use Open Markdown from that editor to select a slow, valid local file. My file repeated the block below 50 times with LF endings and a blank line after each fence. The body was padded on the right with x to 32,768 characters before the newline preceding the closing fence. The block generator is in [measure.mjs](../measure.mjs#L48).
3. While “Opening Markdown…” is visible, replace Mailer with Courier in the still-enabled editor. Wait for the file to open, then choose Playground.

Generate the exact file contents with this expression.

    ('~~~mermaid\n' + 'flowchart LR\n a --> b\n %%@relay 1\n %% '.padEnd(32768,'x') + '\n~~~\n\n').repeat(50)

Expected the editor to protect edits made after the open began, by cancelling the open, confirming the new discard or preventing typing during replacement. Actual result in two runs was silent replacement. The second run showed Courier in the valid preview with Apply enabled. No confirmation fired, Read switched to large.md, and Playground reopened on starter Shop. [Editing](race-typing.png) · [Replacement](race-open.png) · [Return](race-return.png).

Likely cause in [app.mjs](../../../apps/web/app.mjs#L86) lines 86–99. The dirty check precedes the await. [Read.open](../../../apps/web/read/index.mjs#L184) commits the candidate after compilation, then the shell clears the edit request and initialized flag. Line 111 starts the starter on return. Recheck with both picker and drop, and keep the failed-open case intact.

### Should fix before 024 · Theme changes lose Back history and parent export selection

In Playground choose Paid → Payments → Retries → Attempt. Toggle the theme inside Retries, then Back twice. Expected Paid paused and the same named SVG target, as in the control run without the toggle. Attempt survives in the foreground, but Shop becomes pending (poster). In a second run, jump from Retries through Views to Orders. The accessible name changes from “Back to Retries” to “Back to Shop” on theme change alone. This breaks the [return contract](../../../specs/2026-12-14-nested-diagrams.md#L15). [Before](child-before.png) · [After](child-after.png) · [Returned poster](theme-reset.png) · [Sibling](sibling.png) · [Changed theme](lost-back.png).

[Reader.replace](../../../src/reader/session.ts#L213) lines 213–233 recreates the explorer with only the currently visible path and step when the theme differs. [enhance](../../../src/reader/bootstrap.ts#L35) starts a new per-path step map.

### Should fix before 024 · Failed drop has no visible response down the article

At 360 × 640 in Read, open Shop, scroll to Payments, then drop a one-byte file containing FF hex. Expected a visible UTF-8 error with the article retained. The article survived but the alert was at y = −509 to −452 at scrollY 565. Only scrolling to the header revealed the reason. The live alert exists. Its screen-reader behavior is untested. [At drop](drop-below.png) · [At top](notice.png). See [notify](../../../apps/web/app.mjs#L37), the early return at line 93 and [notice styling](../../../apps/web/app.css#L92).

### Should fix before 024 · The reader does not favor visible work

Open the 50-root fixture above and compare when the first and last figures become usable. RFC 020 calls for favoring visible work. The current renderer awaits every root in source order and publishes the entire result together. [Loading](loading.png) shows the preceding Shop with disabled exports during replacement. The scheduling finding comes from [assembleParsed](../../../src/publish/prepare.ts#L115) lines 115–121 and [render](../../../src/reader/render.ts#L42) lines 42–53. [Read.open](../../../apps/web/read/index.mjs#L174) stages offscreen until completion. No claim of a timing threshold failure. This gap was already disclosed in 020.

### Minor · The rename exercise leaves a contradictory caption

Follow step 2 literally and change the graph label only. The worker, board and transfer say site-inbox, while the authored caption and standalone SVG title still say site-commands. The copied description also joins the summary and inventory with a double period. [Preview](resume.png) · [SVG](resume.svg). The caption comes from [Scenarios.md](../../../Scenarios.md#L153). Preserve authored prose and tell reviewers to rename both occurrences if they want matching wording.

### Minor · A familiar short label breaks at the last letter

Open the plain podcast from scripts/demo/examples.mjs in Read at 360 px. Expected Subscribers to fit on one line within the available column. The [plain map](podcast-full.png) strands the s on a separate line in the source node. The precise layout rule was not isolated.

## Walkthrough

| Step | Result | Direct observation |
| --- | --- | --- |
| 1 · Shop | Pass | Paid, map entry into Payments and Retries, Back twice restored Paid in the unchanged theme. Copy system matched the full starter exactly. Edit this view isolated the Payments body. Detached copy warned about parents and produced a missing-parent message on its own. The [whole run](reattached.png) worked again. Shop under Examples included prose. Back 80 ms into entry returned to [Shop](quick-back.png). |
| 2 · Foreman | Pass | Resume paused on the renamed worker. Continue and Download SVG produced the [Resume still](resume.svg). Opened the SVG offline and read its title, description and two deliveries. Also opened dark [Held](held-offline.png) and [Resume](dark-offline.png). A missing lead destination selected exactly the bad token at 22:19, disabled export and marked [Previous version](missing.png). JSON on repeat gave E_REFERENCE, block 1, revision, expected names and range [701,708) for nowhere. Rapid b → boa → board repaired it. |
| 3 · Read | Pass for scripted case | Contents focused When delivery is delayed. Retry, [Source lines 15–33](receipt.png), Edit, Courier and Apply restored Edit diagram focus. [Revised file](revised.md) differed only at line 17, including unchanged sequence and ending. Dropped the actual Platform bytes via DataTransfer, accepted replacement and entered Orders. Example checksums unchanged. The concurrent replacement case above fails. |
| 4 · Embed | Pass | Paid → Payments → Retries → [Attempt](embed.png) and Back twice worked. Only reader.css and embed.js appeared as subresources. In Chromium with JavaScript disabled, [four maps and ordered explanations](no-js.png) remained in source order, including both delivery transcripts and trailing prose. The preview iframe was blocked by frame policy, so this check used top-level navigation. |
| 5 · Desktop | Pass for installed behavior | Isolated CLI installation of the evidence VSIX, actual desktop workbench and Relay command, mixed Markdown, unsaved edits and [Problems](code-problem.png). Line 23 column 20 selected worer. Verified fix, cleared Problems and undo. Also tested ambiguous provder at line 26 column 21. GUI installer picker untested. |

## Acceptance ledger

Pass means the stated check was observed directly or in the named automated run. A passing subset does not clear an untested remainder. The commands and driver results below supplement direct UI interaction and screenshot inspection.

| RFC 020 | Result | Evidence |
| --- | --- | --- |
| Diagnostics, related locations, repair freshness and healthy siblings | Pass | Reader and VS Code tests rejected stale operations and wrong tokens. The mixed article retained the later story, prose and sequence through two broken edits and repair. Related information mapping inspected in host.mjs. |
| Inert Markdown, ordinary diagrams and original code | Pass | [Prose probe](prose.png) printed raw HTML and SVG literally, alt text only and inert local destination. No off-origin request. Mixed sequence source preserved. |
| Mount boundaries and precompiled bootstrap | Pass | One connected controller, independent mixed players, no parser/layout request in embed. Server/worker HTML comparison and import checks passed. |
| Cold versus warm, limits, no layout for prose | Pass | Fresh copy of measure.mjs with output redirected outside repo. Chromium Shop 271/73 ms, WebKit 227/80 ms cold/warm. 50 padded 32 KiB blocks in 2 MiB mounted in 1126/1123 ms respectively. Reader tests rejected 51, 2097153 bytes and a 32769-byte body before engine load. Simple graphs only. |
| Revision, replacement, disposal and cancellation | Pass | Both measurement runs returned E_CANCELLED and only Current document. Reader tests covered out-of-order replies, independent copies, repeated destroy, removal and damaged precompiled payload with static fallback. |
| Visible-first scheduling | Fail | Sequential whole-article publication, finding above. |
| Failed open versus invalid edit | Pass | Old file survived invalid bytes. Known edit showed an inert previous version and blocked export. Read host feedback and concurrent edit failures are listed separately. |
| 009 integration and mixed recovery | Pass | Shop + Platform, reverse order and Shop twice via Playground. 4+3, 3+4 and 4+4 views. Removing the Charge API bracket flagged 34:25 or 160:25 and left two Shop views usable. Repair restored all views without leaving the other [Orders](two-roots.png). Tests covered two mixed mounts and duplicate paths. |
| Remaining combined cases | Untested | Exact crossed timing of two mixed mounts plus a late reply in one run, full 003/005 adapter matrix through both mounts, genuine OS background tab suspension and both external sanitizer configurations. Separate synthetic visibility, parsing, UTF-16, escaping and race checks passed. |

| RFC 021 | Result | Evidence |
| --- | --- | --- |
| No selection, bad lines and explanation | Pass | Prose-only explanation and copy action. Automated damaged-story check verified line, caret and copy fallback. No offending line exists for plain prose. |
| Paste, file input, drop, empty, size, encoding and cancellation | Fail | Accepted all three input paths, rejected invalid bytes and preserved article. Validation tests cover file bounds. Failed drop feedback offscreen. OS chooser cancel untested. |
| Protect revisions during replacement and close | Fail | Dismissing discard kept the draft. Automated drop superseded an older decode. Reload raised beforeunload and dismissal retained typing. Pending replacement lost a later valid edit. Headless page.close with runBeforeUnload closed without a dialog, so actual manual tab close remains unverified. |
| Mixed and connected navigation, source, recovery, edit anchor | Pass | Heading and line destinations, receipt Apply and nested Cancel focus checks passed. Two players and literal sequence. Theme regression tracked separately. |
| Explicit handoff, revision checks, separate file, locality | Pass | Real Playground handoff, rejected unrelated and out-of-date edits in read tests, exact CRLF download. Imported prose left local and session storage empty and URL at /relay/#read. |
| Static shell, article widths, print order | Pass | Served subpath, 990 and 328 px columns. [Print](print.png) and extracted PDF text put receipt, three steps, history, sequence and article ending in order. [Screen restored](return-print.png). Holding print media emulation after afterprint removes temporary posters until screen mode resumes. No paper check. |

| RFC 022 | Result | Evidence |
| --- | --- | --- |
| Jumps, repair preview, JSON and revalidation | Pass | Exact token and JSON above. Verified marker insertion and subsequent edits in Playground tests. |
| Bare, fenced, ambiguous and literal input, live preview | Pass | Bare A → B copied to [one marked static fence](plain.png), unchanged through two more copies. Automated nested literal and unsupported cases passed. |
| Restore by ID, stale actions and narrow selection | Fail | Foreman and narrow selection passed. Recreating an explorer lost hidden checkpoints and changed the still on Back. |
| Portable systems, scoped edits, duplicate targets and CRLF | Pass | [Detached child](detached.png) rejected. Full run matched byte for byte. Tests changed the second identical target, separately restored the selected nested system and preserved quoted tilde fences and CRLF. |
| Named SVG, explanation, clipboard and retry | Pass | Offline light and dark stills, both delivered hops and four numbered sections. Forced clipboard denial opened [manual copy](manual-copy.png). Simulated synchronous click failure showed [retry guidance](failed-download.png). Restored click wrote [Shop poster](retry.svg), opened as XML and verified blocked Charge and waiting Orders. |
| Slow replacement, rapid repair, subpath and phone | Pass | Replaced a 50-root job mid-update. New input accepted in 125 ms. [retrz](nested-error.png) identified line 51. [Repair](repaired.png) stayed on Shop after the older job had time to finish. Warm rename to ready 226 ms including debounce. 360 px switching covered by verify. |
| Cold first paste including engine | Untested | Cold mounted Shop measured above. The normal Playground starts with Shop, which already loads layout. Startup is not a cold paste measurement. |

| RFC 023 | Result | Evidence |
| --- | --- | --- |
| VSIX, clean minimum/installed profile, restricted panel and coexistence | Pass | 1.150.0 in both disposable profiles. Native three flowcharts plus sequence, [peer](code-native-peer.png) claimed three and retained sequence. Relay had three figures, two players and sequence source in both. [Native](code-native.png) · [Relay](code-mixed.png). |
| Unsaved buffer, Problems, actions, identity and UTF-16 | Pass | Broken send, unique fix and undo, ambiguous fix suppressed. Quoted CRLF with emoji selected provder at zero-based 5:17. Broken retrz at 50:24 left Orders usable. Protocol tests rejected stale panel and operation messages. |
| Two files, cursor, reveal, insertion, close/reopen | Pass | [Attempt](code-attempt.png) left editor offset 0. Reveal selected shop.payments.retry. Text file cleared panel. Duplicate Shop and reopened panel began at poster. Insert undid in one operation. |
| Export command origin and library comparison | Pass in fixture | Bundled host with substitute picker produced byte-identical Retries Attempt and Shop poster SVGs. Changing version during save prevented writing. Native Save panel untested. |
| Local dependencies, trust, messages, themes and removal | Pass in tested profiles | Packaged local assets, Restricted Mode, wrong-target rejection, light/dark and [webview offline](code-offline.png). Both uninstalls removed Relay from extension listings and both temporary profiles were removed. |
| Remaining editor matrix | Untested | Save As and old in-flight panel on identical version in real desktop, live disable/deactivation during play, host network isolation, trusted/high-contrast and desktop reduced-motion profiles, native post-uninstall reopening, any newer stable version, Windows/Linux and web-to-editor candidate round trip. |

## Earlier visual review · 009, 013 and 016

I inspected both themes at 1120 and 360 CSS px in Read. The matrix uses tall viewports to show travel, supplemented by 360 × 640 checks. Read caps its article at 990 rather than the 1088 px reference slot, and has 328 px on the phone. Layout choices consequently differ from 009. System sans, default settings. Measurements below use visible SVG bounds and text screen transforms. Originals in [009 references](../../009/references/) were reviewed at both widths for rr and Foreman. These are agent judgments, with no participant scores.

| Case | 1120 light / dark | 360 light / dark | Judgment |
| --- | --- | --- | --- |
| Shop | [L](shop-1120-light.png) [D](shop-1120-dark.png) | [L](shop-360-light.png) [D](shop-360-dark.png) | Meets. Vertical charge chain, amber wait and distinct blocked terminal. Direct Payments action avoids searching below the fold. Compact phone view shows 3 of 4. |
| Platform | [L](platform-1120-light.png) [D](platform-1120-dark.png) | [L](platform-360-light.png) [D](platform-360-dark.png) | Weakest overview. Both use 682 × 2145. Strong gateway and heavy order route, no obvious unrelated route through a label. Long dotted runs require retracing. At 360 only a slice of 23 parts is visible, clipping the outer services until panned. Views is essential. Allowed scroll region, no page overflow. |
| Orders | [L](orders-1120-light.png) [D](orders-1120-dark.png) | [L](orders-360-light.png) [D](orders-360-dark.png) | Meets fit, costly travel. Six inside, dashed outside. 528 × 681 becomes 281 × 1251. Follow Pricing to writer and then Outbox over nearly two screen heights. No horizontal travel. |
| Payment client | [L](client-1120-light.png) [D](client-1120-dark.png) | [L](client-360-light.png) [D](client-360-dark.png) | Meets. Four inside, keys clearly separate from retry and breaker. 390 × 551 to 284 × 634. Awkward Idempotency wrap. No crossing or clipped terminal apparent. |
| rr | [L](rr-1120-light.png) [D](rr-1120-dark.png) | [L](rr-360-light.png) [D](rr-360-dark.png) | Meets state reading, weaker route tracing. 691 × 542 to 288 × 910. The original groups the process and fan-out tightly. Relay makes names and waits clearer, but pale probes cross the heavy owner bundle. Five wide and three narrow crossings per 013, not independently recounted. [First screen](rr-first.png) names Agent 1, Agents 2/3 and laptop. [Next](rr-next.png) separates refused m4-mini from acquired m1-linux. |
| Foreman | [L](foreman-1120-light.png) [D](foreman-1120-dark.png) | [L](foreman-360-light.png) [D](foreman-360-dark.png) | Meets. 972 × 386 to 288 × 760. The amber worker matches the board row and the console and e2e rows stay running. More legible than the original dense command detail, with less evidence about the question itself. Side channel remains traceable. [Pause at bottom](held-bottom.png) works, though upper rows scroll under the dock. |
| Billing | [L](billing-1120-light.png) [D](billing-1120-dark.png) | [L](billing-360-light.png) [D](billing-360-dark.png) | Meets with effort. 455 × 1100 to 288 × 737 focused. Busy and File ready enter separately. Tall feedback scrolls independently. [Full map](billing-full.png) restores the decision and bypass. [Plain](plain-billing-full.png) needs more effort to follow the dashed fork and return to Download. |

Smallest observed diagram type was 12 px on Shop, Platform, Foreman and billing and 13 px on rr and both interiors. Dark keeps amber prominent. Inactive gray paths are harder to track than active routes, particularly on rr. These observations do not establish contrast ratios, physical touch or comprehension. The [plain podcast](podcast-full.png) also strands the final s of Subscribers on a new line at 360. Treat that as a minor wrapping issue when reviewing generic labels.

## Provenance and limits

22 December 2026, America/Chicago. Branch deliver/feasibility at 1372253e5a40e376ebe393eb4226d6cfe74bfefc plus uncommitted work. macOS 27.2.1, Node 24.21.0, npm 11.19.0, Playwright Core 1.63.0, shared Chromium 152 and isolated Chromium 153.0.8010.12, WebKit 26.6 for boundary run. VS Code desktop 1.150.0. Web walkthrough used browser controls, DOM input and file events plus Playwright. Desktop used an external temporary copy of the 023 driver with workbench screenshots and Problems toggle added. No existing evidence script was edited.

- npm run verify exited 0. 224 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo. Bundle checks and packed consumer passed. Bootstrap 23,298 gzip bytes. Build regenerated ignored dist and .qa/web. No tracked or existing evidence rewrite observed. Serving process on 4322 left alone, all served assets compared byte for byte with the build.
- Before and after source SHA-256 was `e59345b4dcfb41e4212e742e6e258b2dc0d0fbedbaeaafb3cce39e3f5def9ab2` using `find src apps scripts Examples -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256`. The examples also use Scenarios.md and Language.md, included in the expanded [input manifest](inputs.sha256).
- Evidence VSIX SHA-256 `bc7bced04611101f090bfcad565c0691e0b5f147cfb3f850f9a0d3511608835f`. Built fresh with node apps/vscode/build.mjs and a temporary output path. Recursive diff of extracted trees was empty. Installed the matching evidence artifact. No stale VSIX.
- Untested beyond ledger entries above include native picker and download cancellation, physical phones and touch, screen reader, actual paper, browser zoom, Firefox, independent font and platform checks, and human repair, preference and comprehension trials. Keyboard spot checks included Tab, Shift+Tab, Enter on rr and Enter on a desktop diagnostic. This is not a full accessibility audit.
