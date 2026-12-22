# Phase 4 · Interactive diagrams

15 December 2026 · Awaiting local QA · [Open Platform](http://localhost:4321/#platform) · [Watch the walkthrough](interactive.mp4) · [Publication](../018/README.md) · [Explorer](../019/README.md)

Refresh any Phase 3 tab on port 4321. The Phase 4 preview uses the package player, explorer and Markdown compiler. The [Phase 2.1 reference](http://localhost:4319/#platform) runs separately. To restart Phase 4, use Node 24 or later and run `npm ci` once, then `npm run start:interactive` from the project root. The older static gallery uses the same port if started separately.

## What to try

1. In [Platform](http://localhost:4321/#platform), click the **Orders** service marked **6 inside**. The whole diagram should zoom toward the service. Open **Payment client**, then use **Back** twice. Check whether you can keep your bearings in both directions. Only parts with an interior open. Try **Views** for a direct jump to another branch.
2. In [Shop](http://localhost:4321/#shop), choose **Paid** below the timeline. Watch the retry, the bank reply and the final delivery. Check the reply label appears only when earned. Playback should stop at 8.50 s. Repeat Paid, interrupt it with **Charge**, then drag the timeline to inspect a different instant.
3. Reload Shop, start playback and open **Payments** mid-transfer. Open **Retries** and play its story. Go Back twice. Shop should return paused at the same instant with keyboard focus on Payments. **Continue** should finish the interrupted transfer once. The [recording](interactive.mp4) returns at 266 ms. The [repeatable touch test](../019/journey.mjs) returns at 350 ms.
4. In [Foreman](http://localhost:4321/#foreman), try **Held** and **Resume** using the keyboard. Check which workers continue while one waits. Switch to the phone layout, change theme and try **Save SVG**. The saved file shows a settled outcome. With reduced motion enabled, step selection goes straight to the outcome and the transcript remains open.
5. In [Shop + Platform](http://localhost:4321/#combined), open an interior and edit its label under **Markdown**. Render with Cmd+Enter or Ctrl+Enter. Check the same view survives the edit. Break a node reference and follow its diagnostic to the source. Check the JSON report, fix the reference and render again. Unsaved drafts live in this page only. **Article** shows the ordered static figures and text. Changing article mode rebuilds the preview and resets playback.

## Package boundary

Use [prepareDocument or remarkRelay](../018/README.md) to generate the HTML. The host supplies unique instance IDs. Load both stylesheets once. Enhance each standalone figure and each connected section once, leaving child figures to the explorer. The following example expects a container of generated markup and a bundler that accepts CSS imports.

```js
import 'relay-diagrams/figure.css'
import 'relay-diagrams/interactive.css'
import { mount } from 'relay-diagrams/player'
import { mountExplorer } from 'relay-diagrams/explorer'

export function enhance(container, report) {
  const controllers = []
  for (const el of container.querySelectorAll('[data-relay-root], figure.relay-figure')) {
    const connected = el.hasAttribute('data-relay-root')
    if (!connected && el.closest('[data-relay-root]')) continue
    const result = connected ? mountExplorer(el) : mount(el)
    if (result.ok) controllers.push(result.value)
    else report(result.diagnostics)
  }
  return () => controllers.forEach(controller => controller.destroy())
}
```

The [player](../../src/player/types.ts) exposes play, pause, replay, seek in milliseconds, immediate selection by step ID, snapshot and destroy. The reader's named buttons play one step through its final arrival. Direct selection and scrubbing are immediate. Autoplay and looping are optional host settings. The [explorer](../../src/explorer/index.ts) owns the current player and saves a separate checkpoint per view. The host must destroy controllers before replacing markup. [The local preview](../../scripts/demo/demo.mjs) demonstrates edits, export and error recovery.

## Verification

Use the browser builds matching the locked Playwright version. The recording also needs Playwright's video encoder and a local ffmpeg executable.

```sh
npm ci
node_modules/.bin/playwright-core install chromium webkit
npm run verify
node evidence/017/parity.mjs
node evidence/019/journey.mjs
node evidence/017/frames.mjs
node scripts/bundles.mjs
node evidence/017/record.mjs
```

- Both the working tree and an isolated clean install passed all 192 tests, the bundle checks and the packed consumer test. [Interaction tests](../../tests/interactive.test.mjs) exercise the preview. [Control tests](../../tests/controls.test.mjs) cover clock ownership, suspension, interruption and teardown. Deliberately freezing the packet position and allowing duplicate mounts broke the targeted checks. Importing layout from the player failed the bundle check. Restoring the implementation passed.
- [Chromium 153 and WebKit 26.6](parity.json) exercised Shop Paid, nested Platform navigation, light and dark Orders at 1120, 720, 360 and 320 px and reduced-motion Foreman Resume. [Desktop and touch traces](../019/README.md) cover focus, scrolling and return. The [publication check](../018/README.md) exercised the packed remark integration with scripting disabled.
- [Bundle measurements](imports.json) give 17,747 bytes gzip for playback and 22,544 bytes gzip for the explorer including playback. Neither entry brings in layout or Markdown compilation. The authoring preview loads those separately in a worker.
- [Ten Chromium runs](frames.json) with rr and Foreman playing together on an Apple M3 Max measured 0.4–0.7 ms p95 synchronous frame work, including a layout flush. This measures the clock callback before the last review fixes. It excludes GPU paint and cannot establish perceived smoothness on a phone.

## QA boundary

The package prepares wide and compact layouts. The proof used four widths. The dense Platform overview still scrolls inside the phone viewport. Single-level zoom applies to visible targets. Skipped levels, sibling jumps and offscreen targets use a short fade. Reduced motion removes camera travel.

Firefox failed to launch with “Could not find profile folder” on this machine. Physical touch devices, screen readers, unaided comprehension, third-party sanitizers and visual sign-off remain open. The shared embeddable reader and app integrations start after this checkpoint.
