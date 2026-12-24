# RFC 017 · Add playback and step inspection

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 6

| Scheduling | Agreement |
| --- | --- |
| Requires | [016](016-render.md) |
| Can run alongside | [014](014-documents.md), [018](018-publish.md) |
| Directly unblocks | [019](019-explorer.md) |
| Owns | `src/player` |
| Product plans | [05](../Plans/03-motion/05-playback.md) · [P0, P3, P4, P5, P7](../Product.md#what-ships) |

Enhance an existing still through `mount` in `src/player`. Keep one owner for elapsed time and reader intent per figure. Reuse the pure sampler and validated render description. The browser entry may import neither the graph parser nor the layout engine.

## Controller

1. Validate the payload and scoped DOM targets before mutation. Keep the original static subtree recoverable. A static map returns success without a clock. A second mount reports a lifecycle error.
2. Wrap the [playback gate](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md) privately. Mark the mount dead before releasing its subscriptions. Reject later commands with `E_LIFECYCLE` and ignore stale frame callbacks, including a retained seek after remount. Maintain preview, playing, paused, inspected and complete states separately from visibility suspension. Implement [the transition table](../Architecture.md#reuse-the-shared-clock-where-it-fits). Explicit interaction cancels pending autoplay. The unstarted clock stays at zero even if the poster shows a later step.
3. Draw by distance along the prepared route. Preserve independent holds and simultaneous transfers. Keep the caption, current position and controls visible. Opening the walkthrough pauses playback. Previous, Next and named step buttons run only the selected step. Stop at its final arrival. Repeated activation replays it and another step supersedes it. Scrubbing, delivery inspection and programmatic outcome selection stay immediate. Full-map switching and resize preserve time.
4. Settle the active step on a reduced-motion change. Preserve the chosen step explicitly at shared timestamps. [Test the actual caption and marks](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest) after restoring motion. An unchanged timestamp alone can mask the next departure. Clear loop intent. Restore poster and text for print or failed enhancement. Destroy observers, handlers and scheduled callbacks idempotently. Ignore superseded generation callbacks and report misuse after destruction.

## Acceptance

Run every [playback exercise](../Plans/03-motion/05-playback.md) with a fake clock and repeat in a real browser. Test manual pause across visibility changes, replay after completion, the three-second loop hold and offscreen suspension on a tall figure. Compare each selected frame to the static output. Use the [comparison case](https://github.com/steamfield/relay/blob/research-archive/evidence/008/README.md) to catch stopping at departure or advancing into the next caption. Keyboard activation of Foreman held and resume must play from 6400 and 10900 ms to 7800 and 12300 ms respectively, with the matching peer states. Direct inspection and reduced motion must show the same results without travel. Both selections offer Continue. For `resume`, completion follows after 2600 ms of playback at 14900 ms. Repeat [the focus regression](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#negative-control-and-restored-run) on Play, Pause, Continue and Replay. Check the active element, its accessible name and the next Tab stop. Complete playback once with focus on Pause and once with focus elsewhere. When live reduced motion removes a focused playback button, focus the selected step. Check for no automatic live narration and no frame callbacks after teardown.

**Exit evidence.** Provide an isolated enhancement build, transition traces, slowest frame samples and an interruption/recovery recording. Return an internal checkpoint that a navigator can restore without initiating playback.

Record the decision and checks in `evidence/017/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
