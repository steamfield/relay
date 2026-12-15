# Local comparison

Run the following from the project root with Node 24.

```sh
cd experiments/008
npm ci
npm exec -- playwright install chromium
node study/verify.mjs
node study/server.mjs
```

The server listens only on 127.0.0.1, port 4320. Use the [condition links and evidence](../../../evidence/008/study/README.md). Use Ctrl+C to stop the server. The verifier starts an isolated copy, checks the negative control and all 18 conditions, and compares the files against the saved manifest. Use the [protocol](../protocol.md) and a fresh [blank sheet](../blank-sheet.md) for each actual session. Keep moderator prompts and notes outside the participant view.

To replace the evidence after an intentional change, stop the study server, run `node study/verify.mjs --record` from this same directory and inspect the resulting captures. This run uses port 4320 to record the actual moderator URLs. The normal verification run uses a temporary port and leaves evidence unchanged.

## Study boundary

The local server sends only a named condition, the figure modules and three generated JSON fixtures. The 003 scanner reads the three Markdown blocks from [Scenarios](../../../Scenarios.md). The 004 encoder produces timed writes and the player samples them directly. The diagram grid and link paths are authored specifically for these three study illustrations. They measure the effect of the presentation mode separately from automatic layout quality.

All treatments have the caption, every participant and an ordered transcript. Only playback imports the Phase 1 animation clock. Reduced motion hides timed controls and retains named steps. Document the setting and keep a reduced-motion run separate from timed exposure. These pages record no answers and send no telemetry.
