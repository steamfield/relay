# RFC 021 · Read local Markdown

15 December 2026 · [Web shell](../../apps/web/app.mjs) · [Read session](../../apps/web/read/index.mjs) · [File and revision checks](../../apps/web/read/files.mjs) · [Tests](../../tests/read.test.mjs)

Run `npm start` and open [Read](http://localhost:4322/relay/#read). The app also runs from the root of a static site. The static output is in `.qa/web` after `npm run build:web`. It contains an [embedded example](http://localhost:4322/relay/embed.html) with a separate bootstrap. The host loads its own local worker and stylesheets. Source text and local paths stay out of the URL.

## Try it

1. Choose **Contents → When delivery is delayed**, then Retry. The waiting mailer and the separate order-history story have their own controls.
2. Expand **Source** below the mailer. The selected fence spans lines 15–33. Choose **Edit diagram**, change Mailer to Courier and choose **Apply**. Focus returns to the Edit button. **Download revised Markdown** writes a new file. The initial file remains untouched.
3. Choose **Shop** under Examples. After entering Payments, inspect its source at lines 32–42. Cancel an edit to return to Payments.
4. Use **Open Markdown**, drop one local file or choose **Paste Markdown**. Empty, oversized and unreadable files leave the current article available. Broken diagrams show the offending line, a caret, repair guidance and a copy action. Source stays visible in the article alongside working neighbors.

## Session behavior

| Event | Result |
| --- | --- |
| File picker cancelled | Preserve the current document and report cancellation when the browser emits its cancel event. |
| Empty, binary, invalid UTF-8 or over 2 MiB | Keep the active session and show a specific explanation. |
| Read starts while a file is still decoding | A new operation replaces the previous one. An older completion cannot replace the newer article. |
| New article ready | Dispose the previous reader, swap the page, reset scroll and expose the new heading and diagram destinations. |
| Playground returns an edit | Match document ID, revision, complete original source, fence index and range. Reconstruct the proposed body using the original delimiters and prefixes, then compare the complete Markdown. Reject any other change. |
| Dirty draft or revised document | Ask before replacing the changed content. Switching tabs alone keeps the draft. A page unload asks the browser to warn about unsaved changes. |

## Verification

With the root dependencies and matching Playwright Chromium installed, run these commands from the project root.

```sh
npm run build:web
node --test tests/read.test.mjs
node evidence/021/capture.mjs
```

Six tests passed. The revised CRLF fixture matched byte for byte after renaming the second fence's worker in the actual Playground. The tests also covered a delayed file read superseded by a drop, bad bytes, local prose, stale or unrelated replacements, cancellation, focus, clipboard fallback and narrow layout. A prose-only paste sent no remote requests or source-bearing URLs and wrote neither local storage nor session storage. The print check verified heading and transcript order and hidden navigation under Chromium print media.

| View | 1120 px | 360 px |
| --- | --- | --- |
| Receipt article | [Desktop](article-1120.png) | [Phone](article-360.png) |
| Contents jump | [Desktop](delivery-1120.png) | [Phone](delivery-360.png) |

In isolated test processes, permitting invalid UTF-8 and skipping the reconstructed document comparison failed both corresponding tests. Intercepting the browser bundle to suppress focus restoration and corrupt the manual clipboard fallback failed three browser tests. The original source and built files remained intact. The restored runs used Chromium 153.0.8010.12.

The screenshots use emulated widths. Physical phones, assistive technologies, operating-system picker behavior and paper print quality remain unverified. These checks cover the local static build. Candidate distribution and user acceptance remain separate.
