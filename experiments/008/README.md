# RFC 008 reproduction

Decision before comparison: reuse a renderer/player only if it preserves the story and the reference visual floor at desktop and 360 px; otherwise identify missing boundaries. Stop and leave the decision open if actual output or readers cannot establish that floor. This is formative, not release evidence.

Install Node dependencies with `npm ci`, then `npx playwright install chromium` and `node render.mjs`. The first Cinegram invocation downloads its platform executable from GitHub; `npx cinegram lint foreman-held.dgm`, `npx cinegram compile foreman-held.dgm -o foreman-held.json`, and `npx cinegram preview foreman-held.dgm -o foreman-held.html` run locally. The preview contains bundled runtime code and is generated, not a production artifact. Only checked-in illustrative sources were used; never upload private diagrams.

The three `.mmd` files copy `mocks/baselines` without edits: common inputs to both renderers, not the full annotated scenarios. `foreman-held.dgm` copies the mock draft; `foreman-ordered.mmd` adds separate directed edges and step numbers to express repeated travels, an approximation because Mermaid's edge steps attach to edges and do not model persistent node state. See accompanying text below. The render command writes SVGs and 2x screenshots with 16px margins at 1120 and 360px; the existing mock captures have their own documented setup. Ordered screenshot disables animation, so it is not evidence of timing.

Accompanying story, for either animation: Claude starts three worktrees; Foreman dispatches all three. site-commands asks Foreman, which forwards the question to Claude; site-commands waits while site-console and site-e2e continue. Claude answers Foreman, which delivers the answer to site-commands, and only then does that worker resume. Timing is illustrative, not real process latency. In the Cinegram draft `set` commands are siblings of `seq`, so do not assume the wait/resume state changes on the intended delivery without checking the compiled timeline and playback.

Study materials: [protocol](protocol.md), [blank sheet](blank-sheet.md). The original mock links failed review. Prepare and verify all 18 study cases before sessions. No sessions have run. Results and limitations are in `../../evidence/008/README.md`.

The corrected Cinegram variant moves persistent sets inside `seq`, changes the poster to 2800ms, and adds a readable hold. Compile and preview `foreman-corrected.dgm` with the same commands, then run `node capture-player.mjs`. The compiled timeline places waiting at 2100ms and resume at 5600ms; runtime interaction remains to be checked.

## Matched comparison for Plan 02

Use [foreman-matched.dgm](foreman-matched.dgm) for all new comparisons. The first two variants trace the investigation. The original starts worker state changes too early. The corrected draft fixes the held interval but compresses the story and omits the intermediate Answer received state.

```sh
npx cinegram lint foreman-matched.dgm
npx cinegram compile foreman-matched.dgm -o foreman-matched.json
npx cinegram preview foreman-matched.dgm -o foreman-matched.html
node compare.mjs
```

The [comparison](compare.mjs) runs in the local Chromium build installed above. Set `DRAFT=1` to see the shorter timeline fail. The matched player runs at the same 1088 and 328 px available widths used for the 1120 and 360 px static captures. The file names for this player use **content width**. The static capture file names use **viewport width**. The latest `render.mjs` adds checkout directly from [Product](../../Product.md) and removes the earlier explicit Beautiful Mermaid palette. Use the defaults across all four plain graphs.
