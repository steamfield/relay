# SIGNED OFF WITH CONDITIONS

Phase 5 agent recheck of deliver/feasibility at `0b25ccf`, compared with `820144a`. No open blocker. Fix and recheck the three navigation and playback issues below before RFC 024. This review does not satisfy RFC 008 or 026 participant sessions or owner acceptance.

## Original findings

1. **Fixed — pending replacement discarded typing.** In Receipt delivery I opened the delayed diagram, selected Mailer, opened the exact 50-fence LF fixture from the [original report](../README.md) and typed Courier while “Opening Markdown…” was visible. I used Open Markdown with a browser file chooser and separately dropped a File via DataTransfer. Both stopped the open, explained why, kept the editor and enabled Apply without a discard prompt. After 1.5 seconds both still showed Courier. Both actual Receipt delivery.revised.md downloads matched the original bytes with only [Mailer] changed to [Courier] on line 17. A failed FF-byte drop from the clean editor kept Mailer and showed the error.
2. **Fixed — original Back history and parent export.** Paid → Payments → Retries → Attempt, toggle, Back twice returned to paused Shop at 8500 ms with paid selected for export. Via Views → Orders the toggle preserved Back to Retries, Payments, Shop in sequence. Toggling about 65 ms into entry to Payments also kept its path and Back. See the distinct scoped and scrubbed cases below.
3. **Fixed — failed drop offscreen.** At 360 × 640, scrolled to Payments in Shop, dropping FF kept Shop and showed the UTF-8 alert at y 0–57. Its new placement has a separate drawback below.
4. **Fixed — visible work.** With the exact large file, 48 placeholders remained at the first progress event observed on the article host. Scrolling to the final placeholder brought roots 32–39 ahead of 5–31 (zero-based). All 50 source bars appeared. With Shop plus 46 padded roots, playback began with nine still pending and the same first figure survived completion. With 12 copies of Shop, I reached Retries while nine systems remained. After changing theme during loading, Retries and source lines 44–65 agreed. Editing Retry worker to Delivery worker and applying changed only the first occurrence in the revised file.
5. **Fixed — Foreman instructions and punctuation.** I followed the amended walkthrough and changed both graph and caption. Resume's SVG title was “Claude answers and Foreman releases site-inbox”. No old spelling remained in the SVG. The explanation passed to the clipboard had one period between summary and inventory. Authored captions still require their own edit.
6. **Fixed — Subscribers.** In the actual Podcast and transfer examples, Subscribers and Reservations each occupied one line. SVG widths were 280 and 281 px in 328 and 288 px slots. No page or map overflow, clipped text or crowded adjacent labels observed at [360](compact-360.png) or [320](compact-320.png).

## New findings

### Should fix before 024 — scoped theme change discards the visible route

In Playground open Shop → Payments → Retries, choose Edit this view, select Attempt and jump via Views to Orders. Toggle the theme. Expected Orders with Back to Retries and Attempt retained, with the editor still scoped to Retries. Actual preview jumped to Retries at queued (poster), 0 ms, with Back to Payments. Also reproduced by backing out to Payments before toggling. A scoped text change survived Apply. [Playground render and setTheme](../../../../apps/web/playground/index.mjs#L144) lines 144 and 351–353 pass the edit block again. [Reader.replace](../../../../src/reader/session.ts#L289) lines 289–298 then overrides the visible path and skips history restoration.

### Should fix before 024 — theme change moves the paused cursor to the export step

Select Paid, let it settle, scrub Shop to 4000 ms, then toggle theme. Expected the blocked charge to stay paused and paid to remain the export choice. Actual cursor jumped to 8500 ms and showed the delivered payment. In Retries, Attempt followed by a scrub to 2100 ms jumped to 4600 ms on toggle. This affects the foreground player even though hidden parent checkpoints survive. [enhance](../../../../src/reader/bootstrap.ts#L47) reapplies select after restoring the checkpoint. [select](../../../../src/player/clock.ts#L149) moves to settleAt.

### Should fix before 024 — sticky error covers Back and Views

Scroll Shop to about 565 px, drop FF and enter Payments with the error still visible. Expected the new view's navigation to be visible and clickable. In light and dark the centers of Back and Views were at y 29. Hit testing returned the notice or its text. It occupied the top 57 px on [phone](notice-360.png) and 48 px on [desktop](notice-1120.png). Dismissing it restores access. [app.css line 92](../../../../apps/web/app.css#L92) overlaps the [explorer's start alignment](../../../../src/explorer/index.ts#L204) at lines 204–205.

### Minor — a failed first document leaves its filename

Start fresh in Playground without visiting Read. Drop large.md and dispatch a worker error on the first progress event received by the article host, as in [the probe](probe.mjs). Expected an empty Read state with the error and no active filename. The article cleared but large.md remained next to Paste Markdown. [Read.open](../../../../apps/web/read/index.mjs#L212) sets the label at line 212 and only refreshes it on rollback at lines 229–233 when a prior document exists. This was fault injection, not a spontaneous worker crash.

## Verification and limits

[Verify log](verify.log) records npm run verify, exit 0, 233 passed, zero failed, skipped, cancelled or todo. Bundle checks and packed consumer passed. Reviewed the source, host, package entry and test changes. Port 4322 served different CSS and was left alone. Compared every asset on 4387 byte for byte with the new build. Chromium 152 preview and Playwright Chromium 153 on macOS. [Probe](probe.mjs) and [output](probe.log) cover file handling, first failure and screenshots. Run from this directory with the built app on 4387. The blank dialog log entry is the subsequent beforeunload between runs.

I also replaced a partially visible 12-Shop article during a theme change. The final new.md had the receipt ranges 5–9, 15–33 and 41–48, correct theme and no stale download. Injecting a worker failure after progress over the edited systems document restored its edited filename, all 12 source bars, nested range and byte-identical revised download. SVG and explanation checks inspected generated browser payloads. The Markdown checks read actual downloads.

I did not repeat unrelated first-pass QA, install the VSIX, inspect its binary contents, run other browser engines manually, use native OS dialogs or physical drag gestures, test assistive technology or physical devices, or conduct participant sessions. No claim about behavior under every scheduling order.
