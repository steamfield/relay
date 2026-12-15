# Moderator protocol — pending

## Validate the study before inviting readers

The [original mock links](../../mocks/study/README.md) are unsuitable for scoring. The quiet controls can appear inert in a still and allow timed play in manual mode. At phone width the mock can replace the whole story with a subset of the poster. The page copy can disclose answers. Keep these links as failure examples.

008 owns a separate local study presentation. Use verified scenes from 009 if available or prepare an isolated presentation against [the canonical stories](../../Scenarios.md). Do not wait for a production player. Keep the same neutral introduction, source facts, caption, ordered text and starting poster across treatments. Remove surrounding prose that answers the questions. Preserve every phase, authored duration and peer. Compact framing may change what is visible, never what happened.

Before a session, check all three stories in all three modes at a 680 px article width and in a 328 px slot at 360 × 640. Record all 18 results, including actual URLs, available actions, visible and accessible text, route outcomes, elapsed times and a capture per case. Include keyboard and pointer input after step changes and a resize.

| Mode | Required behavior |
| --- | --- |
| Still | Poster and complete ordered text. No player buttons, motion or clock. |
| Manual | Named steps change instantly to settled outcomes. No timed action, including after a selection. Waiting does not advance time. |
| Playback | Starts on the same poster. Play, pause, selection, Continue and replay work. Compare arrivals and total durations to the canonical story. |

Check the rr laptop, three hosts, retained lock, release and refusal. Verify Foreman’s continuing peers at 7800 ms, return at 12300 ms and end at 14900 ms. Check the billing archive and failed audit independently. Include a negative control that enables Play after a manual selection or drops a peer. Require a failed check, then a clean rerun. Record a digest manifest of all served HTML, JS, CSS, data, tasks and scoring sheets. If any case fails, repair and repeat before showing it to participants. Attach results to [008 evidence](../../evidence/008/README.md). The author and Shop exercises can proceed separately.

## Session procedure

Recruit at least three people outside the release cohorts; use anonymous IDs. No recruitment or messages have been sent. Seek comparable familiarity with software diagrams and record it. Use one desktop session and at least two at 360 × 640, with the mock's 16px margins; record browser, device, viewport, zoom, theme and reduced-motion setting. Verify the study build against its recorded digests and confirm that it loads locally. Obtain consent and avoid collecting names or sensitive source in notes.

Use the same instructions: “Use this figure to understand what happens. Think aloud. Tell me when you are done.” Do not explain controls before the scenario questions. For each scenario show the opening state for five seconds; hide it and ask what it is about, whether anything waits and on what. Restore it and let the reader explore. Time from reveal to “done”; ask the corresponding questions in `../../mocks/study/README.md` and `../../Scenarios.md` without leading. Record actual response, correctness, first missed cue, control use and recovery time from the prompt to a corrected answer; if no correction, record unresolved and elapsed time. Ask control questions only afterwards. Record whether they relied on motion by asking what evidence supported their answer and whether they could answer from the still; do not infer from a single pause.

| Session | First scene | Second | Third | rr | Foreman | billing |
|---|---|---|---|---|---|---|
| 1 | rr | Foreman | billing | still | manual | playback |
| 2 | Foreman | billing | rr | manual | playback | still |
| 3 | billing | rr | Foreman | playback | still | manual |
| 4 | billing | Foreman | rr | still | manual | playback |
| 5 | rr | billing | Foreman | manual | playback | still |
| 6 | Foreman | rr | billing | playback | still | manual |

Each person sees each scenario once. Use only the verified URLs from the study manifest. Record the assigned treatment and presentation. Treat controls and available text as part of each treatment.

In rr ask specifically whether the finished m1-linux task remains locked, then at release whether it is free; in Foreman ask which peers continue while the question is held and whether it obscures them. Capture errors and recovery without prompting the answer. Route a repeated miss across treatments to static composition; playback-only misses to timing/controls and a repeat. Three sessions cannot establish absence of a problem or causal superiority. Record deviations and stop if the mock fails or the participant withdraws.
