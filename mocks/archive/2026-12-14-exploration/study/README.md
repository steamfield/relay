# Formative comparison: still, manual steps, playback

Status: not run. No participants have seen these mocks. Nothing in this pack is evidence that any treatment helps a reader. This file is the protocol and materials for whoever runs it.

## What it decides

Plan 01 asks whether playback earns its place over a numbered still and over manual stepping. The comparison is formative: it looks for failures of understanding, not a statistically significant winner. Five to six participants per round is enough to find the repeated failures.

## Treatments

All three use direction A and the same source. Open each URL from the `mocks/` folder.

| Treatment | What the participant gets | URL |
| --- | --- | --- |
| Still | The poster with caption, summary and hop list. No controls. | `figure.html?scene=<scene>&page=article&mode=noscript` |
| Manual steps | The same figure with the step index. The participant selects steps; nothing moves on its own. | `figure.html?scene=<scene>&page=article&live=1&mode=reduced` |
| Playback | The full player. The participant presses Play from start and may pause, replay or select steps. | `figure.html?scene=<scene>&page=article&live=1` |

Scenes: `rr`, `foreman`, `billing`. Run one session at desktop width and at least two at 360 px (`page=phone`).

## Rotation

Each participant sees all three scenes, each in a different treatment, so nobody answers the same scenario twice. Rotate with a 3 by 3 Latin square and alternate scene order between participants.

| Participant | rr | Foreman | billing |
| --- | --- | --- | --- |
| 1, 4 | Still | Manual steps | Playback |
| 2, 5 | Manual steps | Playback | Still |
| 3, 6 | Playback | Still | Manual steps |

## Questions

Ask after the participant says they are done with a figure. Do not let them look back for the first-glance questions, which are asked after five seconds of the opening state.

First glance, all scenes: What is this figure about? Is anything waiting? On what?

rr: Which agent holds the hosts at the start? Which agents are waiting, and where are they waiting? When a task finishes on one host, is that host free? When Agent 3 tries m4-mini, what happens and why? Where does Agent 3 end up running? Did Agent 4 wait?

Foreman: How many tasks did Foreman dispatch? Which task stopped, and what is it waiting for? Did the other two stop? Who answers the question? After Claude answers, what has to happen before the worker continues? Does the timing shown tell you how long this takes in real use? (Expected answer: no, it is marked illustrative.)

billing: Was the PDF stored? What did the receipt service refuse, and why? Which part retries? What state is Download in before the retry succeeds?

Controls, playback and manual-step treatments only: What will the main button do if you press it now? How would you see step 2 again? Where is the full text of the sequence?

## What to record

Per question: correct, partly correct, wrong or "could not tell", plus the participant's own words for wrong answers. Per figure: time to say "done", whether they used pause, replay, a step, or the transcript, and anything they said they expected and did not find. Record the width and theme used.

## Reading the results

Playback stays only if it fixes a wrong answer that the still and manual steps both leave wrong for at least two participants, and it introduces no new wrong answer about ownership or waiting. If the still answers every question, ship the still as the default and keep the player behind the one action. A repeated failure on any ownership or waiting question in every treatment is a defect in the static design and goes back to Plan 01.
