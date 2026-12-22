# Recovery · Find a missed moment

**Who:** the same five readers, only after both R3 stories. **Limit:** 45 seconds per trial. **Record:** task `recovery`, six rows per reader.

Something has just happened in a story and the reader missed it. How fast can they find it again? The same content is shown in Relay, ordered Mermaid and Cinegram.

rr and Foreman each have three new variants, with different participants and outcomes from R3. The pages are in `pilot/recovery/`. The facts, events and expected answers are in `pilot/facts/`, one file per story. The practice story is separate and is never scored.

## Schedule

The numbers mean the first, second and third variant of that story, in file-name order. Run the trials from left to right. Each reader meets every variant and every tool once per story, so no answer repeats.

| Reader | First story | Trials | Second story | Trials |
| --- | --- | --- | --- | --- |
| `reader-1` | rr | Relay 1, Mermaid 2, Cinegram 3 | Foreman | Cinegram 1, Mermaid 3, Relay 2 |
| `reader-2` | Foreman | Mermaid 1, Cinegram 2, Relay 3 | rr | Relay 2, Cinegram 1, Mermaid 3 |
| `reader-3` | rr | Cinegram 2, Relay 3, Mermaid 1 | Foreman | Mermaid 2, Relay 1, Cinegram 3 |
| `reader-4` | Foreman | Relay 2, Mermaid 1, Cinegram 3 | rr | Cinegram 2, Mermaid 3, Relay 1 |
| `reader-5` | rr | Mermaid 1, Cinegram 3, Relay 2 | Foreman | Cinegram 1, Relay 3, Mermaid 2 |

Show the first story at 360 px and the second at 1120 px. Keep one width for all three tools within a story, or the times can't be compared.

## Prepare

1. Look up the reader's trials in `pilot/facts/`. `rr-1` to `rr-3` are the three rr variants and `foreman-1` to `foreman-3` the three Foreman ones. In each file, `pages` names the page for each tool, `question` is what you ask and `expected` is the answer. Every variant asks about a different kind of event, so no target repeats.
2. Open `http://127.0.0.1:4330/recovery/index.html` and check that the practice story and the reader's six pages load. The page for `"relay": "1-a"` is Story 1, version A.
3. Every page carries the same written facts. If one tool lacks a fact the others show, stop and mark the trial `unmatched`.

## Run

1. Give one practice turn on each tool with the practice story. Call the tools the first, second and third page.
2. For each trial, open the page with the screen turned away. Relay and Cinegram open just after the event you will ask about. Mermaid has no fixed opening: it repeats the messages in order from the moment the page loads.
3. Read the question aloud, turn the screen and start the stopwatch.
4. Stop at the end of the answer, or at 45 seconds.
5. Ask: "Had you seen this story, or did you already know the answer?" If yes, mark the trial `familiar`.
6. After the last trial, ask how well they knew Relay, Mermaid and Cinegram before today. Record it in `familiarity` on each row.

Score the answer. Which button they used doesn't matter, but note it in `first_action`.

| `outcome` | When |
| --- | --- |
| `pass` | The right event, participants and outcome |
| `waited` | The right answer, but only after waiting for the story to come all the way round again |
| `fail` | Any part is wrong |
| `timeout` | No complete answer at 45 seconds. It counts as a failure and as 45 seconds. |

## Threshold

Each story is decided alone.

- At least four of five readers succeed in Relay without waiting a whole cycle.
- Relay has no fewer correct answers than Mermaid, and no fewer than Cinegram. `waited` is a correct answer here.
- Relay's median time is at least 25% lower than stock Mermaid's.
- Relay's median time is no more than 10% above Cinegram's.

A wrong answer keeps its own time in the median. Excluded trials are left out of every count and must be run again with matched, unseen material.

## Participant sheet

You will see a short story that has already started. I will ask about something that has just happened, and you find that moment.

Tell me:

1. Who or what was involved?
2. How did it turn out?

The question will sound like this: "Find the moment when a request was turned away. Who sent it, who received it, and what happened to it?"
