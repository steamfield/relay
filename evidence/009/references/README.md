# Landing-page comparison

At 360 px, Relay keeps the smallest SVG label at 13 px on both examples. The rr map takes **327 px more vertical space** than the original. The [phone summary](rr-relay-360-first-screen.png) identifies the holder and both waiting agents while the host cards are below the fold. The [Foreman first screen](foreman-relay-360-first-screen.png) keeps the waiting row and both running rows together. Foreman's Relay drawing is 166 px shorter and omits the original's detailed command evidence.

## Measured posters

Each link opens the actual SVG area captured in Chromium 153.0.8010.12 at device scale 1. Columns give the available figure width, drawing width × height and smallest transformed text size in CSS pixels. Dimensions round to the nearest pixel. The [raw measurements](results.json) include per-label bounds, face, scale, source and asset SHA-256 digests and additional frames.

| Scene | Viewport | Original column | Original drawing | Min | Relay article | Relay drawing | Min |
| --- | ---: | ---: | --- | ---: | ---: | --- | ---: |
| rr | 1120 | 1056 | [1006 × 543](rr-original-1120-poster.png) | 10.06 | 1088 | [707 × 542](rr-relay-1120-poster.png) | 13 |
| rr | 720 | 656 | [606 × 327](rr-original-720-poster.png) | 6.06 | 688 | [688 × 554](rr-relay-720-poster.png) | 13 |
| rr | 360 | 328 | [302 × 537](rr-original-360-poster.png) | 7.55 | 328 | [328 × 864](rr-relay-360-poster.png) | 13 |
| rr | 320 | 288 | [262 × 466](rr-original-320-poster.png) | 6.55 | 288 | [288 × 918](rr-relay-320-poster.png) | 13 |
| Foreman | 1120 | 1056 | [1022 × 502](foreman-original-1120-poster.png) | 10.95 | 1088 | [1088 × 386](foreman-relay-1120-poster.png) | 12 |
| Foreman | 720 | 656 | [448 × 1344](foreman-original-720-poster.png) | 14.93 | 688 | [688 × 426](foreman-relay-720-poster.png) | 13 |
| Foreman | 360 | 328 | [310 × 930](foreman-original-360-poster.png) | 10.33 | 328 | [328 × 764](foreman-relay-360-poster.png) | 13 |
| Foreman | 320 | 288 | [270 × 810](foreman-original-320-poster.png) | 9 | 288 | [288 × 764](foreman-relay-320-poster.png) | 13 |

The 1120 px rr preview reserves an adjacent reading column. The original rr page uses Martian Mono on a dark canvas even with a light browser preference. Foreman uses IBM Plex Mono for much of its status text. Relay uses the system stack. These differences matter when judging optical weight. A missing clip or larger label alone cannot establish reader preference.

## Event pairs

| Event | Original desktop and phone | Relay desktop and phone |
| --- | --- | --- |
| All hosts release | [Wide](rr-original-1120-release.png) · [Phone](rr-original-360-release.png) | [Wide](rr-relay-1120-release.png) · [Phone](rr-relay-360-release.png) |
| Agent 2 obtains m4-mini | [Wide](rr-original-1120-retry.png) · [Phone](rr-original-360-retry.png) | [Wide](rr-relay-1120-retry.png) · [Phone](rr-relay-360-retry.png) |
| Claude answers | [Wide](foreman-original-1120-answer.png) · [Phone](foreman-original-360-answer.png) | [Wide](foreman-relay-1120-answer.png) · [Phone](foreman-relay-360-answer.png) |
| Worker has the answer | [Wide](foreman-original-1120-delivered.png) · [Phone](foreman-original-360-delivered.png) | [Wide](foreman-relay-1120-delivered.png) · [Phone](foreman-relay-360-delivered.png) |

rr's original 9 s poster has three active tests. Relay's 3.2 s poster already shows the finished m1-linux test under lock. The original picker keeps playing from the 10.3 s release. The retry capture advances 750 ms from that step. Relay pauses on the release and claim outcomes at 7.7 and 11.6 s. Foreman's 19.5 s poster shows the held call. The original picker pauses on the 22 s answer with the worker already running. A further 1350 ms of playback at 2.5× shows the delivered state. Relay leaves the worker waiting at 11.6 s and resumes it at 12.3 s. Compare corresponding events using the [scenario timing notes](../../../Scenarios.md).

## Reproduce

Run `cd proof/009 && npm ci && node references/compare.mjs` from the project root with the matching Playwright Chromium installed. The [runner](../../../proof/009/references/compare.mjs) requires the pre-existing Astro builds under `~/Projects/rr/site/dist` and `~/Projects/claude-codex/site/dist`. It checks the source trees against the [pinned revisions](../../../Problem-statement.md) and reads the local assets through Playwright request interception. It does not rebuild either site. The captured assets have their own digests because their build provenance is independent of the Git check. The browser blocks remote requests to the reference sites. Relay runs in an isolated loopback preview.

The posters use reduced motion. The event checks activate the original sites' interactive controls and drive Chromium's clock, then seek Relay through its range input. The runner checks poster inventory, generated text bounds, all four events and the 12 px target. Removing m1-linux from a disposable rendered poster fails the named presence check. A designer and engineer still need to judge the visual floor and motion on real devices. Matching dark mode and real browser zoom remain open.
