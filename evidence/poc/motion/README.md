# Motion review

[Revised preview](http://127.0.0.1:4318) · [Original QA build](http://127.0.0.1:4317) · [Recorded playback](walkthrough.mp4) · [Desktop frame](dispatch.png) · [Phone frame](phone.png)

The two previews are local. To restart the revision from the project root, run `cd proof/poc && PORT=4318 npm start` after installing dependencies with `npm ci` in that directory. The original tag remains `poc-phase-1`. This pass stays within the [owner QA checkpoint](../../../Plans/Proof-of-concept.md).

[Architecture and product review, fixes and open questions](Review.md)

## What to watch

1. In Foreman, play from the start. At Assign, the three packets travel at different speeds because they follow different path lengths over the same 700 ms. Each colored stroke ends at its packet. The three workers and their board rows update together.
2. Watch the question travel back through the board. A brief ring at the receiving port and emphasis on the updated status settle over 300 ms. Pause holds the exact appearance, including the ring. Direct step selection skips the accent. Selecting Answer under Resume still leaves the worker waiting.
3. In Shop, open Payments and return during a transfer. The recording returns at 279 ms and continues from there. The automated halfway test uses 350 ms and checks a single arrival at 700 ms.
4. At phone width, check that the diagram stays put as the number of messages changes. The compact summary groups simultaneous sends with the same sender, label and tone. It preserves every recipient. All five parts remain on the page and the full diagram still needs vertical scrolling.
5. Enable reduced motion while a transfer is underway. The player settles the current step and keeps individual steps and deliveries available. Turning the preference off leaves the story paused.

## Verification

The previous Foreman drawing moved by 64 CSS px on a 360 px viewport between the start and the three-way dispatch. The scrubber shortened when the elapsed display gained a digit. The new layout reserves space for the longest result. In Chromium the drawing, Play button, timeline, step controls and editor stayed in place through the tested samples of Foreman and Shop at widths of 320, 360, 390, 600, 720, 768, 860, 960, 1120 and 1440 px.

The [motion checks](../../../proof/poc/test/motion.test.mjs) use real SVG geometry and the browser clock interface. Removing the space reservation, breaking reverse travel, dropping the checkpoint’s motion history, disabling the reduced-motion response and breaking simultaneous grouping each failed the relevant check in isolated copies. The recorded run used a real clock. These checks establish timing and visible behavior in Chromium. They do not establish human comprehension or performance on physical phones.
