# 05 · Animate and inspect the same scene

**Start after [04](../02-static/04-layout-and-components.md).** Give the reader control of a prepared figure. Keep layout and story compilation out of this path.

## Work

- [ ] Build the [compact default](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/figures/quiet-checkout-680.png) with the explicit Preview, Play from start and Continue labels from [DESIGN](../../DESIGN.md). Add Previous and Next, then one Walkthrough disclosure for state, hops, index and transcript. Test a closed disclosure on first use and keyboard access after opening. No inert controls on plain graphs.
- [ ] Switch between compact focus and the whole map halfway through a transfer. Preserve the frame, manual pause and active control. Verify a change of neighborhood at a step boundary never conceals the outcome or moves the pause action out of reach.

- [ ] Validate the payload and expected targets before enhancement. Mount native controls, preserve the transcript and expose only the controller in [Architecture](../../Architecture.md). Static diagrams require no clock.
- [ ] Drive every visual change from the sampled frame. Add phase sequencing, labeled and blocked transfers, directional travel, response terminals, simultaneous departures, held paths and atomic updates for owner status and mirrored rows. Match the selected motion keyframes.
- [ ] Add Play from start, Pause, Continue, Replay and an ordered step index. Pause when the transcript opens. Keep print and no-script text expanded. Play a named step through all its hops and pause at its last arrival. Keep individual delivery inspection immediate. Keep the user's focus, selected indicator and caption synchronized. Track progress without causing reflow.
- [ ] Implement manual and visible-start policies, optional looping, hidden and offscreen suspension, reduced-motion transitions, resizing in flight and print. Release every observer and pending callback on destroy, replacement or failed enhancement.

## Proof

| Exercise | Expected result |
| --- | --- |
| Select Shop `paid`, repeat it, then interrupt with `charge` | Paid starts at 6400 ms, delivers at 7100, 7800 and 8500 ms and pauses. Replay starts at 6400 ms. Charge interrupts and stops at 700 ms. Scrub to 350 ms and verify the frozen transfer. |
| Select `held` before starting while autoplay is pending | The question is held. Continue resumes from that outcome without an unsolicited restart. |
| Pause at 350 ms in rr, resize and switch themes | Three packets stay halfway along their respective paths. Owners remain free until settlement. Resume completes each route in the same instant. |
| Jump from `resume` to `held` in Foreman | The site-commands row and worker both wait again. The answer disappears. Peers keep running. |
| Inspect rr at 14800 and 15500 ms | m4-mini refuses Agent 3, then m1-linux accepts it. A step jump preserves both results. |
| Pause Foreman at 11600 ms on a 360 by 640 px phone | Only the daemon has received the answer. The summary names the next recipient even when it is offscreen. Continue delivers it. |
| Continue from a selected final delivery | Foreman `resume` pauses at 12300 ms with Continue, then holds the outcome for 2600 ms before Replay. Shop’s first selection pauses at 700 ms, then waits 2500 ms before the next send. |
| Enable reduced motion during a reply | The current step settles. Timed activity stops. Selecting another step works immediately. Disabling reduced motion never resumes automatically. |
| Force a visible 250 ms gap from 200 ms at normal speed | Show 300 ms. Discard the excess. A direct seek to 450 ms still shows exactly 450 ms. A hidden gap never advances the clock. |
| Seek on an old controller after remount | Return a lifecycle diagnostic. The replacement retains its own poster and receives no stale frame. |
| Hide and return during a loop hold, then manually pause | Only a previously playing clock resumes. The manual pause survives visibility changes and no queued restart escapes it. |
| Mount two copies, destroy one twice, mount it again | The other instance continues unchanged. The restored one starts from its poster with working controls and no duplicate callbacks. |

Compare sampled stills with the static renderer, including the selected route and current text. Disable a teardown guard to demonstrate a failing late-callback test, then restore it. Record frame costs and inspect the motion rows of the [quality review](../../Quality-bar.md).

**Exit.** P3 and P4 pass. All three stories read correctly at full speed, while paused and without continuous motion. Continue to [06](06-publishing.md).
