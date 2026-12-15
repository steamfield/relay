# Try Relay

From the project root, with Node 24 and npm installed, run

```sh
cd proof/poc && npm ci && npm start
```

Open [Relay on this machine](http://127.0.0.1:4317). For another port use `PORT=4318 npm start`. Stop the server with Ctrl+C. The page and compiler communicate over loopback. Each example keeps its own draft in memory until reload. Copy any edits you want to keep.

For the [motion review](../../evidence/poc/motion/README.md), the original tag runs on port 4317 and the revised working copy runs on [4318](http://127.0.0.1:4318). The default port on a fresh launch is still 4317.

## Five-minute QA

1. **Foreman** opens on Held. Find the waiting worker and its matching board row. Press **Play from start**, then **Pause** during a transfer. Drag the timeline or choose a step to jump to its last delivery.
2. Choose **Resume** and click the underlined **Claude Code → Foreman daemon · Answer** below the steps. At 11.60 s the board has the answer, and site-commands still waits. Click the **Resume** delivery to see the worker running at 12.30 s.
3. **Shop** opens on a timeout. Scrub near 0.35 s or press Play and click **Payments** during the charge. The two dashed neighbors are outside Payments. Press **Back** and check the paused packet before **Continue**. Try the phone icon at the same point.
4. **Plain graph** has no playback controls. Choose **Markdown**, add `  board --> docs[Documentation]` above the closing fence, then **Render** or Cmd/Ctrl + Enter. Try a longer name. Switch between desktop and phone.
5. In Foreman, change `%%@send lead -> board "Start"` to target `typo`. Render, check the error location, restore `board` and render again. The new story should have one set of controls.

If your device requests reduced motion, use the steps and underlined deliveries to inspect the story. Switching to reduced motion during playback settles the current step. Returning to full motion leaves playback paused.

The Markdown button jumps to the editor below the figure. The phone icon uses a 328 px article column. A physical 360 px viewport also changes the header and editor.

## A fourth example to paste

Copy the entire block including its opening and closing fences into the editor.

````markdown
```mermaid
flowchart LR
  reader[Browser] --> api[API]
  api --> db[Orders]

  %%@relay 1
  %%@step send "Load the order"
  %%@send reader -> api "Get"
  %%@state api running "Reading"
  %%@then
  %%@send api -> db "Read"
  %%@state db done "Found"
```
````

This proof accepts one left-to-right rectangular flowchart with `-->` links, or a named root and one adjacent static child. Try plain links, labeled links, workers, clients, rows, subtitles and the story directives in the examples. Full Mermaid syntax, cyclic graphs, groups, ownership and deeper navigation remain outside this checkpoint. The editor displays surrounding prose as source only.

## Check the build

Run `npm exec -- playwright-core install chromium` once if the browser binary is missing. Run `npm test` here for syntax, compiler, layout, playback, HTTP and Chromium checks. Browser tests use their own temporary ports. See the [recording and QA evidence](../../evidence/poc/README.md) and [execution plan](../../Plans/poc.md).
