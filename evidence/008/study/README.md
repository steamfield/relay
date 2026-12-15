# Formative presentation checks

**18 of 18 conditions passed in Chromium 143.0.7499.4.** No participant sessions have taken place. The [manifest](manifest.json) records the served bytes, study and scoring material digests, viewport, URL and capture for each condition. The [results](results.json) include actions, visible text, accessibility tree, elapsed times, route direction, holds, outcomes and selected steps.

[Start or verify the study](../../../experiments/008/study/README.md) before opening these local pages. The same URL adapts to a 900 × 800 desktop viewport with a 680 px article and to a 360 × 640 phone viewport with a 328 px article.

| Story | Still | Manual | Playback | Poster | Duration |
| --- | --- | --- | --- | --- | --- |
| rr | [Still](http://127.0.0.1:4320/rr/still) | [Manual](http://127.0.0.1:4320/rr/manual) | [Playback](http://127.0.0.1:4320/rr/playback) | 3.20 s | 20.50 s |
| Foreman | [Still](http://127.0.0.1:4320/foreman/still) | [Manual](http://127.0.0.1:4320/foreman/manual) | [Playback](http://127.0.0.1:4320/foreman/playback) | 7.80 s | 14.90 s |
| Billing | [Still](http://127.0.0.1:4320/billing/still) | [Manual](http://127.0.0.1:4320/billing/manual) | [Playback](http://127.0.0.1:4320/billing/playback) | 7.80 s | 14.10 s |

The browser test controlled frame time to inspect the instant before and at each arrival. It checked matching initial facts and ordered text across conditions, both input methods, reflow, lack of page overflow, paths clear of plates and the absence of a timing module in manual and still modes. A manual selection that inserted Play in an isolated copy failed its assertion. Restoring the served bytes passed all cases. A separate regression exposed keyboard focus returning to the document when reduced motion hid the primary action. Focus now follows the active step.

The [rr phone poster](captures/rr-playback-360.png) shows all three host locks, including the one for the completed task. The [Foreman desktop poster](captures/foreman-playback-900.png) distinguishes the waiting worker and both peers. The [Billing phone poster](captures/billing-playback-360.png) preserves both branches and the refused delivery. The full Foreman and Billing figures require vertical scrolling on a phone.

These isolated study layouts use the original source facts with fixed illustration templates. They cannot establish automatic layout quality, wall-clock smoothness, screen reader behavior, physical-device legibility or reader comprehension. Run the [counterbalanced study](../../../experiments/008/protocol.md), [author cards](../../../experiments/003/author-task.md) and [Shop exercise](../../../experiments/007/human-script.md) independently before deciding on product acceptance.
