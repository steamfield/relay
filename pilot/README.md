# Run the pilot

These files let you run and score tasks R1 to R6 without knowing the product. Relay draws diagrams from text and can play them step by step. The pilot checks whether 15 people can use it, against thresholds fixed in [RFC 026](../RFCs/026-pilot.md) and the [quality bar](../Quality-bar.md#release-pilot).

Keep participants away from this directory. They see only the study pages, the product, and the "Participant sheet" section of a task, which you print or copy for them. The rest of each script is for you, and `moderator/` holds the answers.

## People

Recruit three separate groups. Nobody belongs to two of them.

| Group | IDs | Tasks, in this order |
| --- | --- | --- |
| Five authors who already write Mermaid diagrams | `author-1` to `author-5` | [R1](tasks/r1.md), [first paste for R5](tasks/first-paste.md), [R2](tasks/r2.md). Afterward one writes the [unfamiliar fan-out](tasks/r2.md#unfamiliar-fan-out), another does [R4](tasks/r4.md), and one completes the [cross-host journey](tasks/r5.md). |
| Five readers | `reader-1` to `reader-5` | [R3](tasks/r3.md), then [recovery](tasks/recovery.md) |
| Five navigation participants | `navigator-1` to `navigator-5` | [R6](tasks/r6.md) |

A reviewer outside these groups (`reviewer-1`) runs the independent checks at the end of R6.

Never record a name, contact detail or employer. Ask each person whether they have seen Relay, its documentation or any story used in their tasks. Anyone who has seen the solution to an exercise cannot count toward it.

## Before the first session

1. Get the frozen candidate directory and check it with `npm run candidate:verify -- <directory>`. Write down the 12-character candidate ID it prints. Every result carries this ID.
2. In the repository, run `npm ci`, then `npm run pilot`. The study pages open at `http://127.0.0.1:4330/`.
3. Unzip `relay-web.zip` from the candidate into an empty directory and serve it:

   ```sh
   unzip relay-web.zip -d relay
   python3 -m http.server 8080 --bind 127.0.0.1 --directory relay
   ```

   The product opens at `http://127.0.0.1:8080/`. It has two pages, **Playground** and **Read**.
4. Print the candidate's `AUTHOR-GUIDE.md`. This is the one-page guide for R2.
5. Copy [tasks/results.csv](tasks/results.csv) to `evidence/026/results.csv` and record there. The files in `pilot/` are part of the candidate, so filling in the original would change its ID.
6. Open each task's pages yourself. Stop if a ballot has fewer than six comparisons, or a recovery story is missing a tool.
7. Rehearse once. Record rehearsals with the cohort `rehearsal` and the ID `agent-1`. They are checked for mistakes but never counted.

## In every session

- Use a fresh browser profile at 100% zoom, light theme, with reduced motion off unless the script says otherwise.
- For a phone width, use the browser's device toolbar at 360 × 640. For a desktop width, make the page 1120 px wide.
- Prepare each page before the participant can see the screen. The product opens on a worked example, which would give answers away.
- Read the quoted lines aloud as written. During a timed task, answer any question with "Do whatever you think is right."
- Use a stopwatch that shows tenths of a second. Stop at the limit, record `timeout`, and move on.
- Record the first attempt, including every failure. Don't tell participants whether they were right until their last task ends.

## Record a result

Add one row per trial. R1 takes one row per comparison, so six per author.

| Column | What to write |
| --- | --- |
| `candidate` | The 12-character ID |
| `cohort` | `authors`, `readers`, `navigators`, `reviewers` or `rehearsal` |
| `participant` | The ID, such as `reader-3` |
| `task` | `R1`, `R2`, `R2-fanout`, `R3`, `R4`, `R5`, `R5-hosts`, `R6`, `R6-check` or `recovery` |
| `story` | The story or part named in the script |
| `width` | Browser width in CSS pixels. For R1, the width in the comparison's heading. For VS Code, the measured width of the preview pane. |
| `method` | Recovery only: `relay`, `mermaid` or `cinegram`. Elsewhere, optionally how they worked, such as `keyboard`. |
| `variant` | Recovery only: the variant's name in `pilot/facts/` |
| `outcome` | `pass`, `fail` or `timeout`. Recovery also has `waited`. Leave empty for R1. |
| `seconds` | Stopwatch time. Needed for R2, R3, R5, R6 and recovery unless the outcome is `timeout`. |
| `rank_relay`, `rank_mermaid`, `rank_beautiful` | R1 only: 1, 2 or 3. Tied drawings share a rank. |
| `complaint` | R1 only: a short label when the author finds Relay's drawing hard to read, such as `small text`. Use the same label for the same complaint. |
| `excluded` | Empty, or the reason the trial cannot count (below) |
| `familiarity` | Recovery only, always filled in: how well they know this tool: `none`, `some` or `regular` |
| `device` | Computer or phone, and browser |
| `first_action` | The first thing they clicked, tapped or typed |
| `answer` | What they said or made |
| `reason` | Why it failed. Required for every outcome except `pass`. |

Quote any note that contains a comma, and keep it on one line. Spreadsheets do the quoting for you.

### Exclude and replace

| `excluded` | Use when |
| --- | --- |
| `exposed` | They saw a solution to this exercise before attempting it |
| `familiar` | They already knew this recovery story or its answer |
| `unmatched` | The page, width or tool shown was not the one planned. If you stopped before they began, leave the result cells empty |
| `prerequisite` | A replacement did this task only to be ready for a later one |

Keep the excluded row. Run the trial again with someone who hasn't seen the material, using the next free ID, such as `author-6`. They take the excluded person's place in the schedule, including the ballot, widths and variants.

Some tasks need an earlier one first. A replacement for R2 does the first paste before it, and a replacement for recovery does both R3 stories. If the earlier task already has its five results, record the replacement's row for it as `prerequisite`.

A wrong answer or a timeout is a result, so never exclude it.

## Score

```sh
node pilot/tasks/score.mjs evidence/026/results.csv
```

Each criterion is reported as:

- `met`: everyone needed has a counted trial and the threshold is reached
- `missed`: everyone needed has a counted trial and the threshold is not reached
- `incomplete`: a counted trial is still missing

Excluded trials are listed separately. If a row breaks a rule, the scorer names the row, scores nothing and exits with status 1. A missed criterion is a valid result, so it exits with 0.

## Decide

The pilot passes only when every criterion is `met`. Anything `missed` or `incomplete` keeps it open. A good result on one diagram or width cannot make up for a miss on another.

For each miss, record the failing state, the width and the RFC responsible. Record failures before repeating any work. When an artifact changes, the candidate ID changes too: start a new results file and repeat the affected tasks with people who haven't seen them. Write the decision in `evidence/026/README.md`.

This pilot is small. It finds problems to fix and says nothing about people in general. The designer and engineer's comparison with the original rr and Foreman pages is separate work, in [RFC 025](../RFCs/025-assurance.md).
