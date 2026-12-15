# RFC 007 facilitated session script

Status: prepared, not run. No participant has used this harness. Nothing in `evidence/007` is human evidence.

Purpose: find out whether readers can open a subsystem and return without losing the question they were
investigating, using the shop fixture, and where the controls or names mislead them. This is the formative
check named in RFC 007. Use different people for R6 (the release-candidate gate).

## Setup

- Five readers who have not seen the shop example. At least two do not work on the implementation.
  Alternate the first session between a 360 x 640 phone-sized window and a 680 px article-width window.
  Participants are identified as P1 to P5 in notes. Record no names, no screen recordings, no telemetry.
- Run `npm run serve` in `experiments/007` and open `/web/index.html?doc=shop`. Keep reduced motion off.
  The first screen must be the unstarted poster (caption begins "Preview"). Reload between participants.
- Facilitator never names a control (Back, Explore system, the path, the stacked plates, the outline).
  Neutral prompts only: "What would you try?", "What are you looking for?", "Say what you expect to happen."
- Start one 90-second timer after reading the first question. Ask the second immediately after the first answer. Keep the clock running through the return to Shop. Record split times without resetting the timer. Keep probes outside the timed journey.

## Tasks

Read aloud, once: "The shop keeps an order open while a card payment times out. Please answer from the
page. I cannot tell you how the page works."

1. "Where is the charge waiting, what tries again, and after how long?"
   Require a visit to Retries. Correct only if all three are right: the Pending charges queue, the Retry worker, one minute.
2. "Now find what closes the order, then get back to where you started."
   Require a visit to Orders. Correct only if the participant names the Close order part (inside Orders, after Payments reports
   Paid) and the page is showing the Shop overview as they first saw it (unstarted poster) at the end.
3. Probe, asked after task 2 and before any explanation: "While you looked inside, did the shop overview
   change because of anything you watched? How do you know?"
   Record whether they believed the inner story advanced the outer one.
4. If the participant played an inner story: "You are now looking at the overview again. Can you play
   it? Where would it start?" (checks Play from start versus Continue.)

## Record per participant (one row each, in `evidence/008/navigation.md` when run)

| Field | Values |
| --- | --- |
| Participant, device and width, input (touch or pointer) | P1..P5, 360 or 680 |
| Task 1 first click | what they pressed or tapped, verbatim target |
| Task 1 result and seconds | correct or not, which fact was wrong |
| Wrong turns | count and what each was (opened the wrong part, expected a different destination, closed the sheet and lost the child) |
| Hidden destination | any place they looked for that they could not find, in their words |
| Task 2 result and cumulative seconds | correct or not, total from first prompt |
| Visited views and return | Retries, Orders, Shop restored on original poster, in order |
| Lost place | yes or no, and the moment (said "where was I?", pressed Back repeatedly, reloaded) |
| Back versus path confusion | any case of choosing one expecting the other |
| Belief about the parent | yes or no, plus the reason given |
| Reached the outline unaided | yes or no, which entry point |

## Repeat by keyboard and with reduced motion

Two team members (not the five readers) complete both tasks using only the keyboard, once with full motion
and once with the system reduced-motion setting on. Record focus location after every entry and return, and
whether a screen reader announced the path once. Use a real screen reader if available; the harness
checks do not establish spoken output. Leave the spoken check pending if no screen reader is available.

In the wide editor, compare focus on the chosen persistent outline entry with focus on the new heading once both behaviors are available. Report each tested behavior separately. Also verify that Play becoming Pause or Replay leaves the same control focused, and that playback finishing while focus is elsewhere never moves it. Record any lost focus or duplicate announcement.

## Pass reading

The R6 rule, applied to this formative round for information only: at least four of five complete both
tasks unaided within 90 seconds with every fact correct. A lost frame, a hidden destination or an
unreachable return counts against the design regardless of time. Report wrong turns by control, not by
person.

## Questions the machine work could not answer

- Do readers read "Back" and the path as two different things?
- Is "Explore system" found without a hint at 360 px and at article width?
- Does the dashed boundary part read as context or as a broken link?
- After watching an inner story, do readers expect the overview to have moved?
