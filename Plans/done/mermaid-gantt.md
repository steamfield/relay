# Plan: Gantt charts that open the system they change

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-run-4, in /Users/riley/Projects/relay-diagrams-mermaid-run4.
Gate: `npm run verify` (50s). When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json, apps/site/package.json, apps/site/package-lock.json

**Status:** done, merged to local `main` 23 December 2026.

This is run 4 of six for [RFC 032](../../RFCs/032-mermaid.md), step 7. It turns [the Gantt plan](gantt.md) into lanes. That plan owns the decisions, and its design is approved. This file owns the order, the contracts and the tests. [DESIGN.md](../../DESIGN.md#gantt-charts) and the [mocks](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt.html) own the look.

The base is run 3's final commit, e48d8a4, or `main` once [run 3](mermaid-structure.md) is merged there.

## Spec

An author pastes a `gantt` chart and gets a plan someone who isn't an engineer can read, wide and on a phone. One line, `%%@changes provider shop.payments shop.bank`, makes a task lead to the parts of a system it changes. A reader clicks the task, sees those parts tagged on the system's own diagram, and comes back to the same task with one button or the browser's Back. The system says which plans will change it.

In scope:
- Every statement of Mermaid 13's Gantt syntax, drawn, listed in the text version or named in a warning. [A table](#what-each-statement-becomes) settles each one.
- `%%@changes`, there and back, with a mouse, a finger, a keyboard, and without scripts.
- A diagram inside a task, with `%%@view plan.provider`, and a plan inside a part.
- Today's line, sections that open on a phone, the text version, the summary, rename, Playground, Read, VS Code, a published site, the guides, and a live plan on the landing page.
- "Planned: Move to the new card provider, 11 to 22 January" below the system's drawing.

Out of scope:
- Moving bars by dragging, links to diagrams in other files, saying which tasks are late, and playing a plan through time.
- Charts Mermaid draws: [pictures.md](pictures.md).
- Changing any drawing of the other five types.

Assumptions:
- Temporary refusals between phases are fine, because nothing is published. Until phase 2 `%%@changes` is `E_UNSUPPORTED`: "Relay can't link a task yet."
- "Today" is the day on the reader's own calendar, compared with the plan's dates as written.
- A page can hold several plans, several systems and several hosts. One arrival is shown at a time on the whole page.

Error model:
- As in run 3. Public functions return `Result`, and a diagnostic has a code, a sentence, a repair and the exact token.
- `E_SYNTAX` for what Mermaid refuses or can't schedule, and for a date in the wrong format. `E_LIMIT` for a limit. `E_UNSUPPORTED` for valid Mermaid that Relay doesn't draw. `E_CONFLICT` for two things that can't both be true. `E_REFERENCE` for a name that isn't there. `W_IGNORED` once per kind.
- Tampered published data is `E_PAYLOAD`. A plan whose own data is bad stays a still with plain links, and the rest of the page works.

Rules that hold in every lane:
- Every other type publishes the same bytes. `tests/published.test.mjs` pins five documents. A document without a plan never reaches new publishing code beyond one check.
- Published data stays version 1 and strict. A new field is left out when it isn't used.
- `@mermaid-js/*` is exactly 13.0.0 and imported only in `src/source/mermaid/`. The player, explorer and payload never import the compiler, ELK or a Markdown parser.
- `src/player/gantt.ts` and everything it imports may import types from anywhere, and values only from other modules the bootstrap doesn't carry. One shared value splits the bundle and puts the bootstrap over its limit. See [Budgets](#budgets).
- No single-sided border, bar, bracket or divider, in a drawing, a page or a doc. Sections, the line on arrival and the "Planned" line have full outlines.
- Dates are never read from the clock at build time. The page's script is the only code that asks what day it is.
- New modules are `.ts`, at most about 250 lines, with functions under 40. Tests go through public entries and compare with literal values.
- The scaffold owns `src/contract.ts`, manifests, lockfiles, stubs and registration. A lane that needs one of those changed stops and asks.
- The words Relay adds live in `src/plan-words.ts`. Layout measures them, render draws them, and the text version and publishing say them, all from there.

### Dependencies

Phase 1's scaffold adds `@mermaid-js/diagram-gantt` at exactly `13.0.0` to `package.json` and its lockfile, and to `apps/site/package.json` and its lockfile, which list every parser by hand. It's MIT, and its peers `@mermaid-js/core` and `@mermaid-js/shared` are installed. Its exports are `.`, `./language`, `./ascii` and `./package.json`. Relay's source imports `parseGantt` from `./language`, and nothing else. Only tests import the plugin from `.`.

Sizes, minified and gzipped with esbuild, and what each does to the `validate` bundle:

| | Alone | `validate` (limit 256,000) |
| --- | --- | --- |
| Today | | 241,099 |
| `parseGantt` | 24,246 | 249,395 |
| All of `./language`, with `isValidId` | 29,301 | 253,531 |
| The plugin, for its public `layout` | 60,299 | 284,080 |

So Mermaid's scheduler doesn't fit. Reaching it means importing the plugin, and its renderer and theme don't get dropped. `schedule` and `parseStrict` aren't exported. `validateDocument` is synchronous, so the scheduler can't be loaded later either. Relay does the date arithmetic itself (2,097 bytes gzip in the prototype) and uses Mermaid's public `layout` as the oracle in tests.

### Mermaid's own cases

From the tag `mermaid@13.0.0`, `packages/conformance/corpus/` and `packages/docs/syntax/gantt.md`, copied into `tests/mermaid/` as in earlier runs. The license is there already.

| File | Valid | Mermaid refuses |
| --- | --- | --- |
| `gantt-cases.json`, 133 | 80 | 53 |
| `gantt-v12-specs.json`, 41 | 41 | 0 |
| `gantt-docs.md`, 11 examples | 11 | 0 |

"Valid" means the parser accepts it. Of the 121 valid cases in the two JSON files, 50 are drawn. The other 71 are the literal exceptions:

| Why | How many | Which |
| --- | --- | --- |
| No tasks, so nothing to draw | 28 | `gantt-cases`: `empty`, `settings-only`, `every-weekday`, `setting-keyword-case`, `acc-keyword-case`, `cr-then-comment-in-acc-title`, `empty-without-line-break`, `blank-lines-only`. `gantt-v12-specs`: `parser/gantt.spec.js#1` to `#12`, `#47` to `#53`, and `v12-docs/gantt.md#7` |
| Mermaid parses it and then refuses to schedule it: no start, too many fields, an invalid date, every day excluded | 36 | The table test asks the plugin's `layout` and expects both to refuse. Their names go in the list when it's written |
| Relay refuses what Mermaid guesses | 4 | `gantt-cases/tag-after-a-field` (end `crit`), `gantt-cases/comments-and-directives` (end `1d %% trailing`), `gantt-cases/no-date-format` (start `2019-09-1`), `v12-docs/gantt.md#11` (end `1s   %% not yet official`) |
| Relay's own rules refuse it: an ID used twice, an end before its start, a click on a task that isn't there | 3 | `gantt-cases/repeated-ids`, `gantt-cases/one-field-tasks`, `gantt-cases/click-unknown-ids` |

All 11 documentation examples get the same dates from Relay's arithmetic as from Mermaid. Two of them, and two of the specs, have no year or no date, so Mermaid's own answer depends on the day it runs. The oracle runs with `TZ=UTC` and `now` at 1 January 2000, where the two agree.

The prototype also matched the oracle on 60,000 random charts: 16,766 identical, 42,692 that both refuse or flag, 542 with a date Mermaid guesses and Relay refuses, and no other difference.

### What each statement becomes

| Mermaid | Relay |
| --- | --- |
| `gantt` | The chart. No tasks is `E_UNSUPPORTED` at the header |
| `title` | The figure's title. A quoted title on `%%@view` wins, then `title`, then front matter. Not drawn inside the picture |
| `section Name` | A group. The same name twice is two groups. One with no tasks is left out |
| A task before the first section | A task with no group, above the groups |
| `Name :id, start, end` | A part. Its name is text, with `<br>` as a line break |
| `Name :end`, no ID | A part Mermaid calls `task1`. It works, and no command can name it |
| `done`, `active`, `crit`, `milestone` | Done, under way, critical, key date. With both `done` and `active` the task is under way, as in Mermaid |
| `vert` | A named line across the chart, not a task |
| A date | A day, or a day and time when the format has one |
| `after a b` | Starts when the last of them ends. A link in the `View`, for the text, not drawn |
| `until a b` | Ends when the first of them starts |
| `5d`, `2w`, `1M`, `1y`, `48h`, `30m`, `10s`, `100ms` | A length, added to the start in UTC |
| `dateFormat` | How dates are read. `YYYY-MM-DD` when it's left out |
| `excludes`, `includes`, `weekend friday` | Days that don't count, shown as days off |
| `inclusiveEndDates` | A written end date counts as a day of the task |
| `weekday monday` | The day a week starts on, for the dates along the top. Monday when it's left out |
| `axisFormat`, `tickInterval` | `W_IGNORED`. Relay picks dates that have room at both widths |
| `topAxis` | Nothing, because Relay's dates are always on top |
| `todayMarker off` | No line for today. Any style after `todayMarker` is `W_IGNORED` |
| `click a href "address"` | A link on the name, as in flowcharts. With `%%@changes` on the same task it's `E_CONFLICT` |
| `click a call go()` | `W_IGNORED`, "Relay ignores click callbacks." |
| `accTitle`, `accDescr` | As in every type |
| A comment after a task on the same line | Mermaid reads it as part of the end, so it's `E_SYNTAX` |

Dates, checked with the plugin's public `layout` in `TZ=UTC`, `America/Chicago` and `Asia/Tokyo`:

| Case in gantt.md | What Mermaid gave | How Relay handles it |
| --- | --- | --- |
| A Friday end | In all three zones the example's Retry has `end` 11 January and `renderEnd` 9 January. Provider has 25 and 23 January. Cut over is on 25 January | The scheduler keeps both. A bar ends at `renderEnd`, the text says the day before, and the next task starts at `end` |
| `48h` over a clock change | From 13 March 2027 it ends on 15 March at 01:00 in Chicago, and at midnight elsewhere. The hour carries into later tasks. From 6 November it ends on 7 November at 23:00 | Can't happen: all arithmetic is in UTC. A format without a time still rounds to days, because `12h` is a length an author can write |
| `2027-03-20` under `DD-MM-YYYY` | 20 March in UTC, 19 March 19:00 in Chicago, 20 March 09:00 in Tokyo, without a word | The strict reader doesn't match, so it's `E_SYNTAX` at the field |
| `after nope` | Today, with the warning `GANTT_UNKNOWN_TASK` | The ID isn't in the chart: `E_REFERENCE` at the ID |
| No year, `MM-DD` | This year, without a warning | The format has none of `YYYY`, `YY`, `x`, `X`: the year is 2000 and one `W_DATE`. The year is never said |
| Only times, `HH:mm` | Today, without a warning | The format has no part of a date: one fixed day that is never said, and no warning |
| `x` | The exact moment, shown in local time | UTC |
| `X` | A start is read as milliseconds, so 1.8 billion is 21 January 1970. An end is read as seconds | Seconds in both places. The table test lists this as a difference |

What `%%@` does in a Gantt chart:

| Command | |
| --- | --- |
| `%%@relay`, `%%@summary` | As in a flowchart |
| `%%@view plan` | The outermost view of a plan may leave its title out, because the chart usually has one. Every other type still needs it (`commands.mjs:150`) |
| `%%@changes task path path…` | Up to six paths |
| `%%@subtitle task "Anna's team"` | A line under the name, 40 characters |
| `%%@legend` | As in a flowchart, which needs a color with a name. Mermaid's Gantt syntax has none, so it's `E_REFERENCE`, as for any unknown name |
| `%%@step`, `%%@send`, `%%@then`, `%%@poster`, `%%@state` | `E_UNSUPPORTED`: "Nothing happens in this diagram, so it has no steps." Repair as for ER and class |
| `%%@kind`, `%%@rows`, `%%@owner`, `%%@take`, `%%@same` | `E_UNSUPPORTED`: "This diagram can't use %%@kind." |

Commands can go anywhere after the header, and can name a task that comes later. The other types keep their rule.

The errors an author sees, word for word:

| Mistake | Code and place | Message | Repair |
| --- | --- | --- | --- |
| Wrong date | `E_SYNTAX`, the field | This date isn't written as DD-MM-YYYY. | Write it as 20-03-2027. |
| Neither a date nor a length | `E_SYNTAX`, the field | This isn't a date or a length of time. | Write an end like 5d, 2w or 2027-01-31. |
| Unknown task | `E_REFERENCE`, the ID | No task has the ID nope. | Use the ID of a task in this chart: retries, provider or cut. |
| Tasks in a circle | `E_CONFLICT`, the start of the first in the source | These tasks wait for each other, so none can start. | Give one of them a date. |
| No start | `E_SYNTAX`, the task's data | The first task needs a start. | Write a date before the end: 2027-01-04, 5d. |
| More than three fields | `E_SYNTAX`, the fourth field | A task has an ID, a start and an end. | Remove this. |
| Ends too early | `E_CONFLICT`, the end | This task ends before it starts. | Change its start or its end. |
| Everything is excluded | `E_CONFLICT`, the end | Every day is excluded, so this task never ends. | Leave a day out of excludes. |
| Two tasks, one ID | `E_CONFLICT`, the second ID | Two tasks have the ID provider. | Give one of them another ID. |
| No tasks | `E_UNSUPPORTED`, the header | This chart has no tasks. | Add one, such as Write the plan :write, 2027-01-04, 5d. |
| Unknown part of a format | `E_UNSUPPORTED`, the format | Relay can't read Q in a date format. | Use YYYY, MM, DD, HH, mm or ss. |
| No year | `W_DATE`, the format | MM-DD has no year, so weekends and 29 February are those of the year 2000. | Write dates as YYYY-MM-DD. |

The repair for a wrong date turns an ISO date into the right format. For anything else it gives 31 January 2027 in that format. The list of IDs has at most three, the closest first.

The errors of `%%@changes`, which come once every diagram in the document has compiled:

| Mistake | Code and place | Message | Repair |
| --- | --- | --- | --- |
| No such part | `E_REFERENCE`, the path | There is no shop.payment in this document. | Did you mean shop.payments? |
| No such part, and no name is close | `E_REFERENCE`, the path | There is no shop.warehouse in this document. | Use a part of shop, such as shop.checkout, shop.orders or shop.payments. |
| The diagram has an error of its own | `E_REFERENCE`, the path | shop has an error of its own. | Fix that first. |
| A borrowed part | `E_REFERENCE`, the path | shop.payments.bank belongs to shop. | Write shop.bank. |
| No `%%@view` on the plan | `E_REFERENCE`, the command | This plan has no name, so a reader couldn't come back to it. | Add %%@view plan under %%@relay 1. |
| No `%%@view` on the target | `E_REFERENCE`, the path | No diagram in this document is called shop. | Add %%@view shop "Shop" to the diagram you mean. |
| The task has no ID | `E_REFERENCE`, the first argument | This task has no ID. | Write it as Cut the build time :cut, after retries, 24d |
| The same, when the new ID would move a date | `E_REFERENCE`, the first argument | This task has no ID. | Give it an ID before its dates, then check that no date moved. |
| No such task | `E_REFERENCE`, the first argument | No task has the ID provder. | Use the ID of a task in this chart: provider, retries or cut. |
| Two diagrams with that name | `E_CONFLICT`, the path | Two diagrams are called shop. | Give one of them another name in %%@view. |
| Another diagram with the plan's name | `E_CONFLICT`, the command | Two diagrams are called plan, so a reader couldn't come back to this one. | Give one of them another name in %%@view. |
| Parts of two systems, or inside two tasks of one plan | `E_CONFLICT`, the first path of the second | One task can lead to one system. | Make this a task of its own. |
| Also a diagram inside | `E_CONFLICT`, the command | This task already opens a diagram of its own. | Remove %%@changes or the diagram at plan.provider. |
| Also a `click` with an address | `E_CONFLICT`, the command | This task already has a link of its own. | Remove %%@changes or the click line. |
| Seven paths | `E_LIMIT`, the seventh | A task can change up to six parts. | Name the group around them. |
| The same path twice | `E_CONFLICT`, the second path | This is already in the list. | Remove it. |
| A second line for one task | `E_CONFLICT`, the second command | This task already has a %%@changes. | Put all its parts on one line. |
| No path at all | `E_SYNTAX`, the command | Malformed or misplaced changes command. | Name at least one part after the task. |
| A path to a note, a mark, a region, a task or a whole plan | `E_REFERENCE`, the path | A plan can't change a note. The last word is note, mark, region, task or plan. | Choose a part or a group. |
| In any other type of diagram | `E_UNSUPPORTED`, the command's name | Only a task in a Gantt chart can say what it changes. | Remove this command. |

An author names a task without an ID by its name in quotes: `%%@changes "Cut the build time" shop.orders`. That is how Relay knows which line to rewrite. The new ID is the first word of the name in small letters, or `task` with a number when that's taken or can't be an ID.

## Contracts (scaffold commit)

The types land in `src/contract.ts` in phase 1's scaffold, all of them, so no lane shapes something the next one won't fit.

    src/
      contract.ts                     shared types
      parts.ts                        a plan never shares parts with another diagram, or with another plan
      plan-dates.ts                   written days and moments to numbers and back; what week or month one is in. Pure
      plan-words.ts                   "11 to 22 January", "Changes Payments and Card provider", legend words
      source/
        mermaid/gantt.ts              the parser's model to a graph: tasks, sections, markers, links
        mermaid/parse.ts              gains parseGantt, still the only caller of a parser
        mermaid/repairs.ts            gains ganttRepair
        gantt/date-format.ts          a dateFormat to a strict reader and writer
        gantt/days-off.ts             excludes, includes and weekend to a question about one day
        gantt/schedule.ts             when each task starts and ends, in UTC
        gantt/problems.ts             the messages and repairs above
      source/letters.ts               how far apart two words are
      markdown/changes.ts             resolves %%@changes once every diagram has compiled (phase 2)
      markdown/closest.ts             the closest names to a wrong one (phase 2)
      layout/gantt.ts                 picks wide or phone, and gives an Arrangement
      layout/gantt-wide.ts            names left, bars right
      layout/gantt-phone.ts           names above strips, and what a closed section shows
      layout/gantt-axis.ts            which dates go along the top, and where the chart starts and ends
      layout/gantt-bars.ts            a task's bar, diamond and check on a strip
      render/gantt.ts                 draws a plan
      render/gantt-bars.ts            bars, diamonds, days off, lines for markers
      render/gantt-legend.ts          its legend
      render/gantt-sections.ts        a long phone plan as several drawings in one element
      render/gantt-text.ts            its text version
      render/planned.ts               "Planned: …" under a system's drawing (phase 4)
      payload/gantt-scene.ts          checks a plan's scene and geometry
      payload/plan-data.ts            what the page's script needs: its shape and its check. Imports nothing by value
      publish/links.ts                which task leads to which figure, once all are laid out (phase 2)
      publish/root.ts                 lays out one root, and writes it (phase 2, out of prepare.ts)
      author/changes.ts               the paths in %%@changes that name a part of another run (phase 2)
      player/gantt.ts                 what a page loads for a plan: reads its data, takes a click, wires the files below (phase 3)
      player/gantt-lead.ts            points a link at a figure, or takes it off (phase 3)
      player/gantt-shown.ts           the open view's map, its drawing and a part in it (phase 3)
      player/gantt-visit.ts           one visit: where from, where to, and its end (phase 3)
      player/gantt-rows.ts            the link over each task, and what gets the focus on the way back (phase 3)
      player/gantt-arrive.ts          opens the view, the story and the map (phase 3)
      player/gantt-line.ts            the line above the system (phase 3)
      player/gantt-tags.ts            finds a place for each tag and keeps it there (phase 3)
      player/gantt-return.ts          back to the task, and the browser's history (phase 3)
      player/gantt-today.ts           today's line (phase 3)
      reader/relink.ts                points the links of an article at the figures on the page (phase 3)
      player/gantt-tags.css           the tag; joined into interactive.css
      player/gantt.css                the line, the rows and today; joined into interactive.css

```ts
export type DiagramType = 'flowchart' | 'sequence' | 'state' | 'er' | 'class' | 'gantt'

export interface View {
  /** There exactly when `type` is 'gantt'. */
  plan?: Plan
}
/** `2027-01-11`, or `2027-01-11T09:30:00.000` in a plan with times. Compared as text, first is earlier. */
export type Day = string
/** What a Gantt chart adds to a view. Tasks are its nodes, sections its groups, and `after` its edges. */
export interface Plan {
  /** Left out when a task lasts whole days. */
  times?: true
  /** The format has no year, or no date at all. Neither is ever said. */
  without?: 'year' | 'date'
  /** One for each node, in the same order. */
  tasks: Task[]
  /** From `vert`. */
  markers?: { label: string; at: Day }[]
  /** Days off inside the plan, joined when they touch. `to` is the day after the last. */
  off?: { from: Day; to: Day }[]
  /** `todayMarker off`. */
  today?: false
  /** 0 is Sunday. Left out for Monday. */
  week?: number
}
export interface Task {
  id: string
  from: Day
  /** The moment it's over, days off left out. Equal to `from` on a milestone. */
  to: Day
  status?: 'done' | 'active'
  critical?: true
  milestone?: true
  changes?: Changes
}
/** What a task changes, in the words a reader sees. */
export interface Changes {
  /** The path of the view that opens. */
  view: string
  /** The parts with a tag in that view, in the order written, each once. Empty when the author named the diagram itself. */
  parts: { id: string; name: string }[]
  /** The title of that view, when it isn't the outermost one, or when there are no parts. */
  place?: string
  /** Each path as written, with its name. A tag also goes on these when a reader opens further in. */
  paths: { path: string; name: string }[]
}

export interface Geometry {
  /** There exactly when the view is a Gantt chart. `routes` is then empty. */
  plan?: PlanGeometry
}
export interface PlanGeometry {
  /** The left and right edge of every strip. Days are spread evenly between them, from `first` to `last`, which are the same at both widths. */
  left: number
  right: number
  first: Day
  /** The day after the last one drawn. */
  last: Day
  /** On their baselines. `below` is the row under a long plan. */
  dates: { x: number; label: string }[]
  datesY: number
  datesBelowY?: number
  /** Where the names of today and of markers go. `todayY` is always there unless the plan turns today off. */
  todayY?: number
  markers: { x: number; label: Point & { text: string; anchor: 'start' | 'end' } }[]
  /** Horizontal, inside every strip. Empty under 4 px a day. */
  off: { x: number; w: number }[]
  /** One for each task, in order. */
  rows: PlanRow[]
  /** On a phone, past 12 tasks. In order, top to bottom, with no gap between them. */
  sections?: PlanSection[]
}
export interface PlanRow {
  id: string
  name: Point & { lines: string[] }
  subtitle?: Point & { text: string }
  when: Point & { lines: string[]; anchor: 'start' | 'end' }
  changes?: Point & { lines: string[] }
  strip: Omit<Rect, 'id'>
  /** For a milestone, the square around its diamond. */
  bar: Omit<Rect, 'id'>
  /** The top left of the check, 12 by 12. */
  check?: Point
}
/** A piece of the phone's drawing. `group` is null for tasks before the first section, which are always in sight. */
export interface PlanSection {
  group: string | null
  top: number
  bottom: number
  open: boolean
  /** What stands under the heading when it's closed. `row.when` holds "5 tasks, all done, 4 January to 22 February". */
  closed: { height: number; when: Point & { lines: string[] }; strip: Omit<Rect, 'id'>; bar: Omit<Rect, 'id'>; check?: Point; status?: 'done' | 'active' }
}

/** What a page's script reads, in one `<script type="application/json" data-relay-plan>` in the plan's figure. */
export interface PlanData {
  version: 1
  path: string
  title: string
  /** Left out when no line can be drawn: turned off, or a format without a year. */
  today?: { first: Day; last: Day; wide: [number, number]; compact: [number, number] }
  tasks: { id: string; name: string; when: string; view: string; parts: { id: string; name: string }[]; place?: string; paths: string[] }[]
}
```

How it behaves:

- `nodes`, `edges` and `groups` are the shared part, as for every type. A task is a node of shape `square` and kind `service` with `status` false. A section is a group whose ID is `section 1`, `section 2` and so on, counted before empty ones are left out. A task's ID can't hold a blank, so the two can't clash. `generated` is set, so nothing opens inside a section, and `generatedNameProblem` says: "A section has no ID." Repair: "Put the diagram inside one of its tasks."
- `edges` has a link for every `after`, from the earlier task to the later one, each pair once. `until` gives none. The index publishes `edges: []` for a plan, so the explorer's check that every link is drawn needs no exception.
- `insideText` says "3 tasks" and "1 task". Markers aren't counted.
- `shareParts` is false whenever one side is a plan, two plans included. `%%@same` to a task is `E_REFERENCE`: "A task isn't a part of a system." Repair: "Borrow a part of the system it changes."
- A figure of a plan has `data-type="gantt"` even though it has no scene. That's how `loadPlayers` knows. Every other still keeps its bytes.
- A plan's scene is never published. `validateScene` still checks it before it's drawn. `checkGeometry` wants a route for every link today (`src/payload/geometry.ts:136`), and it runs before a type's own check. For a geometry with `plan` it wants none. The scaffold changes that.

### Links

`Task.changes` is filled in by `compileDocument`, because layout has to measure the words. The address isn't known then, so render takes it separately.

```ts
// markdown/changes.ts. After group(). Adds changes to the views it's given, before they are frozen.
export function resolveChanges(roots: Root[], fences: Block[], report: (problem: Diagnostic) => void): void
// source/parse.ts. On ParsedView as `requested`, left out for none and never published
/** One `%%@changes` as its author wrote it. Nothing outside the chart has been looked up. */
export interface Requested { task: NamedRange; paths: { segments: NamedRange[]; range: Span }[]; range: Span }
// publish/root.ts
export interface ArrangedRoot { root: Root; id: string; views: PreparedView[]; index?: ViewIndex }
export async function arrange(doc: Document, root: Root, opts: CheckedOptions, errors: Finding[]): Promise<ArrangedRoot | undefined>
export function write(arranged: ArrangedRoot, opts: CheckedOptions, ties?: Ties): Result<PreparedRoot>
// publish/links.ts
/** What the figures of one root take from other roots, by the path of the view. A task ID is only unique inside one plan. */
export type Ties = ReadonlyMap<string, ViewTies>
export interface ViewTies { links?: TaskLink[]; planned?: Planned[] }
/** `to` is the path of the view that opens. `figureId` is left out when it can't be reached. */
export interface TaskLink { task: string; to: string; figureId?: string }
/** `written` has the figure ID of every view that has HTML, by its root and then its path. Two roots can have one name. */
export function tiesBetween(doc: Document, written: ReadonlyMap<Root, ReadonlyMap<string, string>>): ReadonlyMap<Root, Ties>
/** What the tasks of its plans say and lead to, without figure IDs. Goes on PreparedRoot as `ties`, left out for none. */
export function tiesText(root: Root, ties: Ties): string | undefined
// render/figure.ts, one more argument at the end
export function figure(…, shared = false, ties?: ViewTies): Result<string>
// author/changes.ts. Every mention of a part of `run` in the %%@changes of the whole document, its own plans included
export function changesMentions(document: Document, run: Root): Mention[]
```

- The view that opens is the longest path that holds every named part. `shop.payments.retries` alone opens `shop.payments`. With `shop.orders` it opens `shop`, and the tags are on Payments and Orders. `shop` alone, or with others of `shop`, opens `shop`.
- The words name what gets a tag, so what a reader reads and what they then see agree: "Changes Payments and Orders". The text version also says where inside: "Changes Retries, inside Payments, and Orders."
- `place` gives "Changes Paid and Refunded in Orders", and "Changes Online shop" when there are no parts.
- A linked row has `<a data-task="provider" data-relay-to="shop" href="#figure-id" tabindex="-1">` inside its `<g data-node>`, around the face and all the words. The face is as big as the row, lies over the strip and the bar, and takes the pointer, so a click anywhere on the task follows the link. The strip and the bar aren't in the `<a>`, because lines for days have to pass between them. `drawing()` only takes links that start with `<a href=` out of the tab order, so this one says it itself, in both drawings and in a section's own. The text version has the same link without `tabindex`, around "Changes …".
- `drawing()` and `Draw` don't change. `render/drawing.ts` is in the bootstrap, which has 34 bytes left. `figure()` gives `drawing()` a table of types whose `gantt` already knows the addresses, and hands them to `sectioned()`.
- A row that names parts but leads nowhere is `<g data-task="provider">` with the same words in `muted` and no arrow. The room for the arrow stays.
- `assembleParsed` arranges and writes each root as it does now, and `ready` gets a plan without links. When the queue is empty, it writes again only the roots with ties. A document without `%%@changes` stops at one check.
- Links lead only to views that have HTML after the first writing, never to one that was only laid out. What a task says comes from the compiled document, so it's there when a drawing failed.
- `fitWarning` belongs to `arrange`, or a root that's written twice warns twice. `write` gives its diagnostics the range of the view that failed.
- A drawing without a figure has nowhere to lead: `renderSvg`, `renderSheet` and `npm run diagrams` draw every "Changes …" in `muted`, without an arrow. So does `renderFigure`. `compile` and `parse` see one chart and leave `changes` out.
- If writing again fails, the root keeps its first HTML, without links, and the diagnostic is reported at the plan's fence as any render error is. The other roots aren't affected, because that root's figures are still there under the same IDs.
- A target whose drawing failed, or was never emitted because its parent failed, gives one `W_LINK` for each task, at its first path: "Shop couldn't be drawn, so this task leads nowhere." Repair: "Fix the error in shop first." The message has the title of the view that would open, and the repair names the path of the diagram that has the error. When the target was never drawn because a diagram outside it failed, that is the outer one.
- `tiesText` is JSON of plain lists, in the order of the views: for each link the task, `to`, whether it can be reached, and the words "Changes …". No figure ID is in it, because those change with every edit of the other root. Planned tasks aren't in it either: the reader brings those up to date without building anything again, so a root that has nothing else has no `ties`.
- In a strict build an error anywhere already stops everything, so this only shows in the reader and VS Code.

### The page

```ts
// player/playable.ts, in the bootstrap
/** The explorer mounted on each root. Replaces the set the explorer kept to itself. */
export const sessions: WeakMap<HTMLElement, Pick<Explorer, 'open' | 'current' | 'player'>>
/** Adds behavior to a figure that never plays. Returns how to take it away. */
export type Still = (figure: HTMLElement, open: typeof sessions) => () => void
export const stills: Partial<Record<DiagramType, Still>>
loaders.gantt = async () => void (stills.gantt = (await import('./gantt.js')).gantt)
// player/gantt.ts
export const gantt: Still
// player/gantt-lead.ts, written in the scaffold. Lanes a and d use it
export function lead(link: Element, figureId?: string): void
export const leadsTo: (link: Element) => string | undefined
// player/gantt-shown.ts, written in the scaffold. Lanes a and c use it
export const openMap: (root: HTMLElement) => HTMLElement
export const shownDrawing: (map: HTMLElement) => HTMLElement | SVGSVGElement | undefined
export function partIn(map: HTMLElement, id: string): Element | undefined
// player/gantt-visit.ts, written in the scaffold. Lanes a, b and c use it
export interface Departure {
  figure: HTMLElement; around: Element[]; path: string; task: string; from: 'drawing' | 'text'; top: number
}
export interface Visit { departure: Departure; task: PlanData['tasks'][number]; title: string; root: HTMLElement }
export const current: () => Visit | undefined
export function start(visit: Visit, close: () => void): void
export function end(): void
export function planOf(departure: Departure): HTMLElement | undefined
// player/gantt-rows.ts, lane a. Lane b calls rowOf
export function rows(figure: HTMLElement, data: PlanData): () => void
export function rowOf(figure: HTMLElement, departure: Pick<Departure, 'task' | 'from'>): HTMLElement | SVGElement | undefined
// player/gantt-arrive.ts and gantt-line.ts, lane a
export function arrive(departure: Departure, data: PlanData, sessions: typeof Sessions, again?: boolean): boolean
export function line(visit: Visit, back: () => void, show: (part: string) => void): HTMLElement
// player/gantt-return.ts and gantt-today.ts, lane b
export function leave(departure: Departure): void
export function back(): void
export function watch(sessions: typeof Sessions, arriveAgain: (departure: Departure) => void): () => void
export function today(figure: HTMLElement, data: PlanData): () => void
// player/gantt-tags.ts, lane c
export type Edges = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>
export function place(part: Edges, size: { w: number; h: number }, around: { words: Edges[]; ends: Edges[]; others: Edges[]; bounds: Edges }): Point
export function tags(visit: Visit): () => void
// reader/relink.ts, lane d
export function relink(host: Element): void
```

What stays in the bootstrap, in full: the type's name, its row in the index's limits, the noun "task", the rule in `shareParts`, the loader, the call to `stills[type]` in `staticMap` with its cleanup, `:scope > [id]` in place of `:scope > svg` in `drawsAll` and `visibleSvg`, a check in `capture`, `sessions` in place of the private set, the rule for closed sections in `targets`, and `open()` that says so when the view didn't open. Today `switchTo` takes the explorer down and `open()` still returns success (`src/explorer/index.ts:215`). The scaffold of phase 1 makes all of it, so a later phase can't find out that it doesn't fit.

- `loadPlayers` finds `data-type="gantt"` and imports `player/gantt.js`. A page without a plan downloads nothing new. The reader and VS Code have the code already and set `stills.gantt` themselves, through `registerStill`.
- `staticMap` runs for a plan on its own and for one the explorer shows, so the hook does too. When the explorer leaves a plan, the hook's cleanup takes off the rows and today's line. It doesn't end a visit, because a plan inside the system it changes has just been left.
- If the file doesn't load, the links still work as plain links.
- A visit names a plan by its path and not by its figure, because a reader builds figures again. An edit in Read also replaces the `<article>` around both diagrams, so `Departure.around` has every element around them, and `planOf` looks in the closest one that is still on the page.
- Every plan that leads somewhere, and every diagram a task can lead to, has a name. So both are in a `[data-relay-root]` with a session, also when it has one view. A plan without a name has today's line only.

### Sections that open on a phone

The layout is one drawing with everything open. Exports, `renderSvg` and `npm run diagrams` draw that. Only `figure()` cuts it, only on a phone, and only past 12 tasks:

```html
<div id="x-v0:compact" data-layout="compact" class="relay-sections">
  <svg aria-hidden="true">dates, names of markers, room for today</svg>
  <details class="relay-section" open>
    <summary>
      <span class="relay-hidden">Payments, 6 tasks, 1 March to 28 June</span>
      <svg aria-hidden="true"><g data-group="section 2">name and chevron</g></svg>
      <svg aria-hidden="true" class="relay-closed">one line and one bar</svg>
    </summary>
    <svg aria-hidden="true">the tasks, with one data-node each</svg>
  </details>
  …
  <svg aria-hidden="true">dates again, and the legend</svg>
</div>
```

| Who expects one drawing per width | What happens |
| --- | --- |
| `drawsAll` in the player | Asks for two elements with an ID, `figure:wide` and `figure:compact`, and each target once inside. A `div` passes as an `svg` does |
| `visibleSvg` and `targets` in the explorer | Finds the `div`. A part's button takes its place from the part's own `svg`. In a closed section Chromium still gives a part its old size, so `targets` hides the button of anything under `details:not([open])` that isn't in its `summary`. So do the rows and tags of phase 3. A `toggle` places them all again |
| `capture`, for the zoom | Gives nothing for an element without a `viewBox`, so opening a task's diagram on a phone fades instead of zooming |
| `drawing()` in render | Isn't changed. `figure()` calls `gantt-sections.ts` for the compact drawing when the geometry has `sections` |
| The payload | One geometry with `sections`, which have to cover it from top to bottom without a gap |
| `figure.css` | The outline and offset ground of a section are the element's, in Relay's variables, so they fit it open or closed. `[open] .relay-closed` is hidden |
| Print | Shows the wide drawing and hides the compact one, as today, so every section is there. Nothing has to open |

Each `svg` is a window on the same drawing: `viewBox="0 {top} 328 {bottom - top}"`. `sections` include the gap of 18 px between them, so the element has no margin of its own. A closed section is placed as if its tasks weren't there. Sections start open when a task in them is `active`. With nothing under way all are closed, each with its one line and one bar.

### Arriving

A click, a tap or Enter on a row or on its link in the text version, in this order. `gantt.ts` does the first two:

1. Find the figure in the link's `href`, then its root. If the figure isn't on the page or its root has no session, let the browser follow the link. A click with a modifier key or another button is the browser's too.
2. Keep the row's distance from the top of the window, for the way back.
3. Put the line in the root as its first child, above the explorer's bar. It goes in before the view opens, because a zoom measures the root when it starts.
4. Open the view with the session's `open()`. If what's open isn't the view or around it, first open the closest view around both, then one step at a time down to the target. So the shop's own Back leads up through the shop, also when the reader had Orders open. `open()` doesn't move focus or scroll. If it fails, take the line off and stop here: no tags, no focus, no entry in the history, and no plain link either. The explorer has already said what's wrong.
5. Pause the view's player. It keeps its step. One that never started stays as it was.
6. On a phone, press `.relay-scope` if it's there and isn't pressed, so the whole map shows.
7. Start the visit, then put the tags over the drawing.
8. Add one entry to the browser's history, with the same address.
9. Focus the line, and scroll it to the top. Smooth, or at once with reduced motion.

The line is `<div class="relay-visit" role="status" tabindex="-1">`: "**Move to the new card provider** changes [Payments] and [Card provider], 11 to 22 January", with the button "Return to Checkout rebuild". It's tinted with a full outline. Part names are buttons that scroll their part to the middle of the window, or of the map when it scrolls by itself, and then focus the part's button if it has one. A button doesn't say which part it's for, so it's the `.relay-enter` that stands where `targets` puts it: over `partIn`, or over the heading of a group. If the reader has moved to another view, the name opens the arrival's view first. On a phone the button is below the words at full width, at least 44 px high. Without a title it says "Return to the plan".

A visit ends with the button, the browser's Back, another arrival, or when either root is unmounted. An observer on `data-relay-active` of both roots sees that. A plan that was built again by then counts as the same one, so an edit of the plan in Read ends nothing. Moving around inside the shop doesn't end it. The line stays, and the tags follow the open view: a path tags the part it names, or the part it's inside, in whichever view is open. A view that holds none of them has no tag.

If the plan is inside the system it changes, `sessions` gives the same root for both, and everything above works without a special case. Returning opens the plan's view first.

### Tags

The tag is a `span` in `.relay-map`, over the drawing like the explorer's buttons, `aria-hidden` because the line says the same. It's 82 by 22 with a dot, "Changes", and a pointed left edge, in `ink` with `paper` words. It's placed again on `relay-view`, `relay-draw`, a resize and a scroll of the map. A system has no `<details>` in its drawing. `relay-view` comes from the root and brings another map, so the tags of the last one have to go. `relay-draw` comes from the figure and doesn't bubble. A part the story has cropped out has no size, so its tag hides.

The place is the first of these that covers no words and no arrowhead in the drawing, stays inside the drawing or at most 14 px above it or beside it, and doesn't reach over another part:

1. The top right corner: 13 px above the part, 14 px past its right side.
2. Above the part, 3 px clear, with right edges level.
3. The top left corner, the mirror of the first.
4. Along the top, the space above, the bottom edge and the space below, in steps of 8 px from the right.
5. Down the right side, then the left.

If nothing is free, the same list again without the rule about other parts. If still nothing, the first.

Tried in a browser on all 303 parts drawn in `docs/`, `Examples/` and the landing page's diagrams, at 1088 px and at 328 px, one tag at a time (606 tries): every one had a free place at step 5 or earlier, in all of the five types there are.

| Free at | Flowchart | Sequence | State | ER | Class |
| --- | --- | --- | --- | --- | --- |
| Wide: corner / elsewhere | 226 / 22 | 20 / 0 | 11 / 4 | 6 / 4 | 10 / 0 |
| Phone: corner / elsewhere | 143 / 105 | 5 / 15 | 9 / 6 | 3 / 7 | 10 / 0 |

Marks weren't counted, because a path can't name one. The sixth type is a plan, and a path can't name a task either, so nothing in a plan is ever tagged. A group's tag sits on its outline, and wasn't in the trial.

### History

- Each entry of ours has `relay: { page, visit }` beside what the router stored, and keeps the address. `page` is a random word made once per load, so an entry from before a reload, or from another page, is never taken for ours. `visit` counts up.
- An arrival from an entry that has none of ours marks it with `replaceState` and the number `at`, which is 0 the first time. Then `pushState` adds its own with the next number. A later arrival from an entry of ours only pushes. The entry a router added during a visit has none, so it's marked as well.
- When the router stores something that isn't an object, there's no place for ours, and history is left alone. The numbers rise along the history, so comparing two of them gives the direction.
- The module keeps `at`, the number of the entry the reader is on. One `popstate` listener for the page compares the entry's number with it:

| The entry's number | What happens |
| --- | --- |
| None, or another `page` | The visit ends. Nothing moves, because the entry is the site's |
| The same as `at` | Nothing. A router pushed an entry of its own on top, and it was left |
| Lower | Back. The visit ends, and the reader returns to the task of the first visit after that entry |
| Higher | Forward. That visit arrives again, without a new entry |

- So Back from a second arrival goes to the second task, with no line in the shop, and Back again goes to the first task.
- "Return" calls `history.back()` when the current entry has our `page` and the number of the open visit. Otherwise it returns directly. Pressing it again while the browser is still going back does nothing.
- A router can push an entry with a copy of our state on top of ours. The button's `history.back()` then lands on the same number. The button was pressed, so that landing returns to the task. A plain Back to the same number still does nothing.
- The site keeps its own `history.scrollRestoration` throughout. With automatic scrolling the browser restores the old position after `popstate`. Relay puts the task or Planned link in place just after that, before the next paint. With manual scrolling it does so in `popstate`. Back over the page’s own links and Forward to a visit can use the positions the browser remembers.
- A router can save the visit’s scroll under the same key as the article. For up to a second Relay checks before each paint. If the router puts the reader back at that exact scroll, Relay puts the task or link back where it was. Relay stops checking when the reader scrolls anywhere else, uses the wheel, touches the screen, presses a key or pointer button, or goes through history again.
- Some routers replace the article after Back. When a plan mounts during that second and the old task or link is gone, Relay looks for it again in the same article. For a Planned link it opens the same view and looks for the same task and plan. A matching path in another article won’t do. If nothing matches, the browser’s position stands.
- A page can scroll inside an element. After the window has moved by the difference, a row that still isn't in sight is brought in with `scrollIntoView({ block: 'nearest', behavior: 'instant' })`. Nothing more moves when it's in sight.
- A visit whose plan or target is no longer on the page just ends. The listener goes when no `[data-relay-active]` on the page holds a plan any more. It can't go with the last plan that is shown, because a plan inside the shop is hidden while its reader is in Payments. A cleanup runs before the root loses the attribute, so look a microtask later.
- An element with `data-relay-history="off"` around a plan leaves history alone. VS Code's panel has it.
- Returning opens the plan's view with `open()`, asks `rowOf` for the row, focuses it without scrolling, then scrolls at once by the difference between its place now and the one kept. `rowOf` opens a closed section and puts the row in its place before it answers, because an observer would do that a frame too late. A plan that was rebuilt meanwhile is found again by its view path and task ID, and otherwise the visit just ends.

A small page with the same calls was tried in Chromium: Enter on the row, close the section, browser Back, Forward and the button. Focus and scroll came back to the pixel each time, the section opened, and the history held one entry for the jump. With scripts off, the link went to `#shop` and Back returned.

### The reader

| | |
| --- | --- |
| Unchanged | `matches` compares the source of a run, as now. For a run with `ties` it also compares those. Same source and other ties: build the figures again and give them the old `position()`, so a story keeps its place |
| Hashes in IDs | A root that didn't change keeps its element, whose IDs hold the old hash, so `Article.roots` can't say where it is. After the new article is in the page, `relink` makes a map from view path to figure ID out of the `[data-relay-index]` of the elements in it, and calls `lead` for every `a[data-relay-to]`: in drawings, over rows, in text versions, and under "Planned". A path that isn't there loses its `href`. The map belongs to one host |
| Mounted off the page | `replace` mounts every root in an element that isn't in the page yet. So `gantt` can't look for a target when it starts. `rows` looks when it places the rows on a page |
| One by one | `ready` shows a plan without links. When the article is finished, a root with ties replaces its early copy with that copy's `position()`. Today every early copy is kept, and the plan never gets its links, tried |
| What `position()` doesn't have | Which sections of a plan are open, and where the focus is. A copy with the same source gets both from the one it replaces. `session.ts` does that, because `bootstrap.ts` has no room |
| Planned tasks | Every connected figure gets an empty place for them before it's mounted. A diagram that stays gets only the new words, so its story, its visit and its position aren't touched |
| The one in use | `used` is the element of an early copy. When that copy is replaced, it's the new one |
| A stale preview | It's a clone of the map, so it takes along rows and tags. Remove them. It's inert, so its links lead nowhere |
| A target with an error | The plan's words stay, without a link. The next good version has it again |
| An open visit | It lives in the shop's root, so it stays if the shop stays. If the shop is rebuilt, it's gone |

VS Code's panel replaces its HTML on each render, so the line and the tags go, as the plan says.

### Registration, all in the scaffold of phase 1

`diagramType`, the header list and `otherDiagram` in `preamble.ts`; the reader map in `scanner.mjs`; `types` in `render/svg.ts`; `place()`; `payload/index.ts`; `opened`, `mostInside` and `entry` in `payload/views.ts`; `insideText`; `loaders` and `stills`; `registerStill` in the reader (VS Code's panel uses `loadPlayers`); `viewIndex` in `document.ts`; `scripts/styles.mjs` for `gantt.css`; `scripts/bundles.mjs`. The bundle script finds the first entry by excluding `player/(sequence|state).js`. It has to exclude `player/gantt.js` too, measure it, and refuse `dist/(render|payload)/(gantt|plan)`, `dist/plan-` and `dist/source/gantt` in the player, explorer and bootstrap.

### Limits

| | |
| --- | --- |
| Tasks | 60 |
| Sections | 12, counted without empty ones |
| Links from `after` | 100 |
| Markers | 8 |
| Parts for each task | 6 |
| Time covered | 100 years |
| A name, a section, a marker | 80 characters |
| A subtitle | 40 characters |
| Views in one set, characters in a fence | As now, 50 and 32 KiB |

A plan doesn't count toward `W_CROWDED` and never gives `W_FOLD`. It has no direction to lose.

### Budgets

| What | At e48d8a4 | Limit |
| --- | --- | --- |
| Bootstrap, gzip | 35,626 bytes | 35,840, not raised, and 35,806 for phase 3, which adds nothing to it. 35,715 with everything the scaffold adds, tried |
| Player, explorer | 29,184 and 34,926 | Same limit |
| What a page loads for a plan | new | 7 KiB, raised from 6 in phase 4's scaffold and from 6.5 for the review of phase 3. All of phase 3 was written once, quickly, and measured: 4,946 bytes. The scaffold has 2,174. In phase 4's scaffold it's 5,024, with lane 3b still to come: see below |
| `validate` | 241,099 | 266,240, raised from 256,000 in phase 2's scaffold. It was 254,923 after phase 1 |
| Layout of 60 tasks, both widths | new | 100 ms CPU |

6 KiB, the first limit, doesn't hold lanes 3b and 4c. With both written quickly it was 6,155 bytes, 11 over:

| | Bytes, gzip |
| --- | --- |
| Phase 4's scaffold, with lanes 3a, 3c and 3d merged | 5,024 |
| Lane 3b, as phase 3's prototype had it | about 760 |
| Lane 4c, as a prototype | about 380 |

So the limit became 6.5 KiB, and 7 with what the review of phase 3 asked for. With lanes 3b and 4c and those fixes it's 6,812 bytes. Only a page with a plan loads this file.

The bootstrap has 125 bytes left after that, and how the lazy file is written decides it. These were all built and measured:

| `player/gantt.ts` | Bootstrap |
| --- | --- |
| Imports no value the bootstrap has. It gets `sessions` as an argument | 35,715 |
| Gets the shared checks as arguments too | 35,818 |
| Imports `check` from `payload/check.js` | 36,181 |
| Imports from the explorer or `playable.ts` | 36,163 to 36,311 |

The last two are over because esbuild then makes a third chunk of what both share. So `payload/plan-data.ts` has a small check of its own and imports nothing. The prototype kept the table of limits by type in `views.ts` and of nouns in `insideText`, which saves 31 bytes.

`validate` has 1,077 bytes left under the old limit, and reading `%%@changes` with its messages needs more. It runs in VS Code and in builds, and no reader downloads it. If it nears 260 KiB, look for messages that say the same twice.

## Phases

Every phase depends on the one before, so ownership only has to be disjoint inside a phase. gantt.md has three phases. Its second is two here: a link that works without scripts is complete by itself, and the page's script needs that link to exist in every host before anyone can test it. The guides, apps and landing page are the last phase, as in run 3.

### Phase 1: A plan, wide and on a phone

Demo: `npm run diagrams -- Examples/plan.md --out out --phone` draws the checkout plan both ways, and the 26 tasks of the long mock. The same file opens in Read, where a long plan's sections open and close on a phone.

The scaffold adds the package, the types, the registration, the bootstrap's part, all stubs, and `plan-dates.ts` and `plan-words.ts` with their code, because three lanes use them. It copies Mermaid's cases. It writes `Examples/plan.md`: the plan of gantt.md with its `%%@changes` lines left out until phase 2, and a small `shop`. It writes `tests/gantt-fixtures.mjs`: the ten-task plan and the long one of the mocks, each as source, as a literal `View`, and as literal wide and phone `Geometry` checked against the mock by hand. Where a brief and the fixture differ, the fixture wins, except that its geometry is an example lane c doesn't have to reproduce to the pixel. Lanes d and e test on it. `tests/gantt.test.mjs` goes from Markdown to a figure, fails in the scaffold and passes when all lanes land. The scaffold also changes `tests/mermaid.test.mjs:42` and `tests/markdown.test.mjs:140`, which use `gantt` as a type Relay refuses, to `journey`. It adds the entry for `gantt` in `tests/diagram-types.mjs` with `lends: false` and `borrows: false`, and makes `tests/any-inside-any.test.mjs` leave out `%%@same` and the neighbor for those. It updates Architecture.md.

Tests and code of a lane go to separate agents, tests first. Lane e starts when lane b has merged, so four run at once.

Test cases:
- Every valid case of Mermaid's gives Mermaid's own dates, and every refused one its range. The exceptions are listed.
- The example publishes "4 to 8 January", "11 to 22 January" and "25 January", in `TZ=America/Chicago`, `Asia/Tokyo` and `UTC`, byte for byte the same.
- So does a plan with `48h` from 13 March 2027 (13 to 14 March), one with `x` dates, and one with `X`.
- `2027-03-20` under `DD-MM-YYYY` is an error at that field, with "Write it as 20-03-2027."
- `after nope`, a circle, a first task without a start, four fields, an end before its start and `excludes` of all seven days each give the error in the table, at its token.
- `MM-DD` gives the same page in any year, one `W_DATE`, and no year anywhere. `HH:mm` gives times and no warning.
- A task that is both done and active is under way.
- A section without tasks isn't there. Two sections with one name are two.
- Every name can be read whole at both widths. No text is under 12 px, and none overlaps.
- A one-day task in a year-long plan is at least 8 px wide at 328 px, and its row is at least 44 px high.
- Weekends are shown at 4 px a day and not at 3.9.
- Thirteen tasks on a phone are in sections that open, twelve aren't.
- Which sections start open follows `active` in the source, whatever the date.
- With scripts off, a section opens by keyboard, and both states have a full outline.
- A plan with sections mounts in the explorer. The button of a part in a closed section can't be reached by keyboard, and is over its part again when the section opens.
- Print shows every task.
- A plan of ten weeks has the same first and last day at both widths, though a phone shows months and a page shows weeks.
- A plan with an `after` publishes, though no link is drawn.
- `%%@view plan` without a title takes the chart's, and says "Plan" when there is none. A flowchart still needs one.
- The legend has only what's in use, and wraps at 328 px.
- 61 tasks and 13 sections give an error at the first one over when marked, and a warning when not.
- A task opens a flowchart, a part opens a plan, and both come back. A task called `bank` in a plan inside `shop.payments` is an ordinary task.
- The text version lists each section with its tasks, dates, state and what they wait for.
- A scene whose bar isn't where its dates are is refused.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/gantt.ts, src/source/mermaid/parse.ts, src/source/mermaid/repairs.ts, src/source/mermaid/reading.ts, src/source/mermaid/ids.ts, src/source/scanner.mjs, src/source/commands.mjs, src/source/arguments.mjs, src/source/still-commands.ts, src/source/selection.mjs, src/source/graph.mjs, src/source/parse.ts, src/markdown/views.mjs, src/markdown/same.mjs, Language.md, tests/gantt-source-regressions.test.mjs | contracts, src/source/mermaid/er.ts | tests/gantt-source.test.mjs, tests/gantt-cases.test.mjs, tests/source.test.mjs | codex | merged | deliver/mermaid-run-4-1a | source tests pass |
| b | S | src/source/gantt/, tests/gantt-dates-regressions.test.mjs | contracts, src/plan-dates.ts | tests/gantt-dates.test.mjs | opus | merged | deliver/mermaid-run-4-1b | same dates as Mermaid in three time zones |
| c | M | src/layout/gantt.ts, src/layout/gantt-wide.ts, src/layout/gantt-phone.ts, src/layout/gantt-axis.ts, src/layout/gantt-bars.ts, src/layout/place.ts, src/layout/input.ts, src/core/prepare.ts, tests/gantt-layout-regressions.test.mjs | contracts, src/layout/rows.ts | tests/gantt-layout.test.mjs, tests/layout.test.mjs, tests/fit.test.mjs | opus | merged | deliver/mermaid-run-4-1c | layout tests pass, other drawings unchanged |
| d | M | src/render/gantt.ts, src/render/gantt-bars.ts, src/render/gantt-legend.ts, src/render/gantt-sections.ts, src/render/gantt-text.ts, src/render/description.ts, src/render/figure.ts, src/render/figure.css, src/render/window.ts, DESIGN.md, tests/gantt-render-regressions.test.mjs | contracts, src/render/tables.ts | tests/gantt-render.test.mjs, tests/gantt-sections.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-4-1d | drawings match the mocks, light and dark |
| e | S | src/payload/, tests/gantt-payload-regressions.test.mjs | contracts, src/payload/tables-scene.ts | tests/gantt-payload.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-4-1e | payload tests pass, bootstrap under its limit |

Scaffold: f1f3320
Tag: mermaid-run-4-phase-1

#### Lane 1a brief

- Goal: `gantt` source becomes a `ParsedView` with its tasks, sections, links and commands.
- Interface: `readGantt(source): Graph`, `parseGantt` beside `parseEr` in `parse.ts`, `ganttRepair` in `repairs.ts`. It calls `schedule(model, places)` from lane b and works against its stub until then.
- Behavior:
  - `parseGantt` from `@mermaid-js/diagram-gantt/language` gives `{ model, diagnostics }`. `model.tasks` have `id, text, section, tags, fields, start, end, prevId, range, dataRange`, with `text` ending in a blank when the source does. Trim it.
  - `section` is an index into `model.sections`. A task before the first has none, and its `group` is null.
  - `<br>` in a name is a line break. In a section or a marker it's a blank. Text goes through `readText`.
  - Find the range of an ID, a start and an end inside `dataRange`, by counting commas in the source. A task with a fourth field has an empty `id` in the model, so check the fields before anything else.
  - Mermaid takes a duplicate ID and lets the last one win. Relay refuses it at the second.
  - `Plan.off` comes from lane b's `isOff`, asked for every day of the weeks and months the tasks touch, joined when they touch each other. Not under a format without a date.
  - A task without an ID gets the one Mermaid makes up (`task1`), or the next free one when an author wrote that ID.
  - `after` a marker gives a date and no link, because a marker is no task.
  - No tasks is reported before a bad `dateFormat`, and a bad date in the first task before a bad `click`. `mentions` are sorted by place, because commands can stand between tasks.
  - Generated IDs (`task1`) are in no `mentions`. `mentions` holds every written ID: at the task, in `after` and `until`, in `click`, and in the commands.
  - The parser skips `%%@` lines anywhere, so `commandsAfterGraph` doesn't apply to a plan. The order of the commands among themselves does: `%%@relay` first, `%%@view` right after it.
  - Commands resolve against all tasks, including later ones.
  - `%%@subtitle` works. The refused commands use `refuseStillCommand`, which gains `same`.
  - `%%@changes` is known to `arguments.mjs`. In this phase it's refused at its name.
  - The title comes from `%%@view plan "…"`, then `title`, then front matter. A plan inside a part takes the part's name, as every view does. With none of the three, the view's title is "Plan", because the index refuses an empty one, and `PlanData.title` is empty so the button says "Return to the plan". `%%@view plan` with one argument is allowed for this type only.
  - `inside()` in `selection.mjs` names the types Relay draws. Add the Gantt chart. `preamble.ts` is done.
- Entry points: `scan`, `select`, `childDeclaration`, `parse`, `toView` (it copies a fixed list of fields, so `plan` has to be added), `project`, `commandsAfterGraph`, `destination` and `generatedNameProblem` in `views.mjs`, `borrow` in `same.mjs`, `refusal` in `ids.ts`.
- Invalid inputs: only a header; `GANTT`; a task without a colon; a name with a colon in it (`Q: with: colon :a, …` ends the name at the first one, as in Mermaid); an ID with dots, such as `a-b.c`; an ID in another script, such as `été`; CRLF; a `%%` with no words; `click` on a task that isn't there; a comment after a task.
- Mutations: commands that only find tasks above them; a duplicate that silently replaces the first task; a section index used after empty sections are removed; the fourth field reported at the task's name.
- Decisions already made: a marker is no node, so `%%@view plan.sale` on one is `E_REFERENCE`, as for any unknown part.
- Out of scope: date arithmetic, `%%@changes`.
- Done when: the listed tests pass, `npm run check` is clean, and Language.md has the syntax, the dates and the table of commands.

#### Lane 1b brief

- Goal: when each task starts and ends, exactly as Mermaid says when it's sure, and an error when it isn't.
- Interface:

```ts
// source/gantt/date-format.ts
export interface DateFormat { times: boolean; without?: 'year' | 'date'; read(text: string): number | undefined; write(time: number): string }
export function dateFormat(format: string): DateFormat | { unknown: string }
// source/gantt/days-off.ts
export function daysOff(settings: Pick<GanttModel, 'excludes' | 'includes' | 'weekend'>, format: DateFormat): { isOff(day: number): boolean; unread: string[]; unreadIncludes: string[] }
// source/gantt/schedule.ts. Times are milliseconds in UTC.
export interface Times { from: number; to: number; next: number }
export function schedule(model: GanttModel, places: Places, format: DateFormat): Times[]
/** Where each field of each task is, for the messages. */
export interface Places { id(task: number): Span; field(task: number, field: 'start' | 'end'): Span; word(task: number, field: 'start' | 'end', id: string): Span; data(task: number): Span; format: Span }
```

- Behavior:
  - Formats: `YYYY YY MMMM MMM MM M Do DD D HH H hh h mm m ss s SSS A a Z ZZ x X`, literals in `[…]`, and any other character that isn't a letter as itself. A letter that is none of these is unknown.
  - Reading is strict: the whole text has to match, the date has to exist, `Do` needs the right ending, and `hh` needs 1 to 12. `YY` over 68 is in the 1900s.
  - Missing parts are the year 2000, January, day 1 and midnight. `Z` and `ZZ` move the time to UTC.
  - `x` is milliseconds and `X` is seconds, in both places.
  - Lengths: a number with an optional fraction and `M y d w h m s ms`. Days and weeks round to whole days. Months keep the day, or take the month's last one: 31 January and `1M` is 28 February.
  - A task with one field starts at the `end` of the task above it in the source, across sections.
  - `after a b` is the latest `end`. `until a b` is the earliest start. Either can name a later task.
  - Days off push an end that comes from a length or `until`, one day for each day off from the day after the start to the end, and for days that adds. A written date in ISO form isn't pushed. `next` is that end, and `to` is the last moment before the days off it ends with. Later tasks start at `next`.
  - A date in `includes` wins over `excludes`. Mermaid 13 reads only dates there, so a weekday is `W_IGNORED`. `weekends` is Saturday and Sunday, or Friday and Saturday with `weekend friday`. Something in `excludes` that is no day, weekday or date is `W_IGNORED`.
  - Without times in the format, `from` and `to` are rounded to the nearest day at the end, and never while adding up. A task that would be empty gets one day.
  - A milestone is at the middle between its start and its end, and on that day when the format has no times. So `from` equals `to`.
  - More than 10,000 days off for one task is "Every day is excluded". More than 100 years from the first start to the last end is `E_LIMIT` at the last end: "A plan can cover up to 100 years." Repair: "Check the year in this date."
- Invalid inputs: `2027-02-30`; `5 d`; `-5d`; an empty field; `after` with nothing; a task that waits for itself; a circle through `until`; `0d` on an ordinary task; a year of `0000`; a number of 400 digits.
- Decisions already made: `1.5d` is two days, as in Mermaid. Messages have a curly apostrophe, as all of Relay's do. The reader checks for a fourth field and an ID used twice before it calls `schedule`.
- Mutations: rounding after each task, which gives `12h, 12h` two days; `to` used where `next` belongs, so Cut over lands on 23 January; the local time zone used in one place, which only the runs in Chicago and Tokyo show; `excludes` checked on the first day of a task too.
- Done when: `tests/gantt-dates.test.mjs` passes in the three zones. It starts Node once for each. For the 50 drawable cases, the documentation and 500 seeded random charts it compares with the plugin's public `layout`, called with a small fake context, `TZ=UTC` and `now` at 1 January 2000.

#### Lane 1c brief

- Goal: the geometry of a plan at both widths.
- Interface: `layoutGantt(view, width): Arrangement`. `place()` calls it for the type and passes `{ kind: 'fits' }`. No ELK, and nothing asynchronous.
- Behavior, wide, 640 px and up. Below that the phone's arrangement at that width:
  - Names take 384 px of 1088, or 36% of a smaller column. The strips go from there to 25 px before the right edge. For 1088 that is 384 to 1063.
  - Inset 14, offset ground 9, a heading 34 high. A row is at least 30 high with 8 between rows and 10 below the last. Type is 15 px with 18 between lines. The dates end 14 px before the strips, use the short months ("11 to 22 Jan"), and break before "to" when they're wider than 140. A name wraps where its own dates would come closer than 12 px, so "Move to the new card provider" stays on one line as in the mock. The fixtures keep the mock's single lines, which `advances.json` measures wider.
  - A subtitle is under the name, then "Changes … →".
- Behavior, phone, always 328:
  - Inset 12, offset 6, a heading 38 high. Name, dates, "Changes …" and then the strip, 28 high, from 12 to 308. 18 px between tasks.
  - The dates line ends with ", done" or ", under way". A task that hasn't started says ", after Show delivery dates", with two or more names joined as in any list, and nothing when it waits for nothing.
  - Past 12 tasks, `sections` with the height, the words and the bar of each when closed.
- Both:
  - The chart starts at the week or month of the first day and ends at the end of the last one's. That is decided once, from the dates that fit on a phone's strip, and used at both widths, so today's line has one pair of ends: whole weeks when a phone has room for days or weeks, whole months otherwise. Whole hours or days for a plan with times. At a wide width, dates that are weeks then start at the first whole week inside.
  - Dates along the top are at the smallest of these steps that puts 64 px between them: 1, 5, 15, 30 minutes; 1, 3, 6, 12 hours; 1 day; 1, 2 weeks; 1, 2, 3, 6 months; 1, 2, 5, 10, 20, 50 years. Seconds and milliseconds continue below that. "4 Jan", "Mar" or "09:30". The first says the year, "4 Jan 2027", and one that would then touch it is dropped. Past 12 tasks they repeat below.
  - For the example at 1088 the chart is 4 to 31 January, 24.25 px a day, with "4 Jan 2027", "11 Jan", "18 Jan" and "25 Jan". On a phone the first two would be 6 px apart and read as one, so the dates go every two weeks: "4 Jan 2027" and "18 Jan". Dates stand at least 8 px apart.
  - Bars are 18 high in the middle of their strip, 1 px inside their dates on each side, and at least 8 wide. In the example: x 385 and 119 wide, x 555 and 289 wide, and the milestone's middle at 905. On a phone: 13 and 51, 87 and 125, 239.
  - A bar that would pass the right edge because it's 8 wide moves left. A diamond reaches 9 px each way and is kept inside the strip the same way.
  - A check is in the middle of a bar of 22 px or more and 5 px beside a smaller one. It goes on the left when the right has no room.
  - Names of markers are in a row 20 px under the dates, starting 5 px right of their line, or ending 5 px left of it when there's no room. Today's name has a row of its own that is always reserved, unless `today` is false or `without` is set. Two markers whose names touch stand one under the other.
  - Every number is whole. Only `advances.json` measures text.
  - "2 inside" on a task goes in its `Box`, as for any part. Two months count as 60 days when the dates for a phone are picked.
  - `Plan.off` covers every week and month the tasks touch. Clip it to the chart, and leave it out under 4 px a day.
  - One `Box` for each task, the size of its whole row, so an opener and a focus ring go around the row. One rectangle for each group.
- Entry points: `place`, `validateGraph` (limits, `routes` and links that aren't drawn), `prepareFitted`, `phoneLayout`, `onePhoneWidth`, `fitWarning`, `drawnOnly`.
- Invalid inputs: one milestone and nothing else; a plan of one day; 60 tasks over nine months; 100 years; a name of 80 characters without a space; a plan with no sections; one of 40 minutes; a marker on the last day.
- Mutations: the number of days counted without the last one; days off drawn under 4 px a day; a milestone at its midnight instead of the middle of its day; whole weeks that start on Sunday when `week` says Monday.
- Done when: the listed tests pass, and every diagram in `docs/`, `Examples/` and the landing page keeps its geometry.

#### Lane 1d brief

- Goal: the geometry becomes the drawings in the mocks, with their text version.
- Interface: `plans`, a `Draw`, registered in `render/svg.ts` by the scaffold, and `sectioned(view, id, theme)`, which `figure()` calls.
- Behavior:
  - `mocks/032/tools/gantt.mjs` has the numbers and colors. Done: `tint` with a `done` check. Under way: `face` with an `action` outline and `action` 4 px out of register. Not started: `face` with `stroke`. Critical: 3 px instead of 1.25. A milestone: a diamond in `stroke`, and a check beside it when it's done.
  - A section uses `enclosures`, as a group in any type. Strips are `paper` on its ground, days off `tint`.
  - A marker is a dashed line, `5 4`, in `stroke`, behind the bars. On a phone it's only in the strips.
  - Today has an empty `<g data-today>` behind the bars of each strip area and one for its name. Nothing is drawn in it here. The first says where its line starts and ends, in `data-top` and `data-bottom`, and the second its baseline, in `data-y`.
  - One `[data-node]` for each task with a `.face` the size of its row, and one `[data-group]` for each section, in order. Nothing for `edges`, so `drawsAll` gets none.
  - The legend's words, in this order: "done", "under way", "not started", "critical", "key date", "days off". Only what's in use. Markers and today have their names beside them.
  - The figure has `data-type="gantt"`, and `region` uses the title.
  - The text version starts "This plan runs from 4 to 25 January 2027.", without the year when there is none. Then a list with each section and its tasks: "Move to the new card provider, 11 to 22 January, under way, critical, after Retry failed charges." "Cut over, 25 January, key date, after Move to the new card provider." Then the markers: "Marked on the plan: Summer sale, 1 July." A task that is neither done, under way nor a key date says "not started".
  - A year is said with a date only when it isn't the plan's first: "20 December 2027 to 5 January 2028" and "3 to 8 January 2028" in a plan that starts in 2027. With times: "11 January, 09:00 to 17:00".
  - `summary` holds a `span` for screen readers, and is a focus target with the ring around the whole section. The chevron points down when closed and up when open, as in the mock.
- Entry points: `figure`, `describe`, `relations`, `inSentences`, `listsByGroup`, `names`, `windowFor`, `renderSvg`, `renderSheet`.
- Invalid inputs: a title with `<`; a name in Arabic; a legend with all six at 288 px; two sections with one name.
- Mutations: a section's outline drawn on one side only; a closed section whose tasks can still be found by the keyboard; "critical" missing from the text; a legend entry for days off that weren't drawn.
- Done when: the listed tests pass, screenshots at 1088 and 328 px, light and dark, were compared with `gantt.html`, `gantt-dark.html` and `gantt-long.html`, all 11 documentation examples were looked at, and DESIGN.md says what is built.

#### Lane 1e brief

- Goal: a plan's scene, its index entry and the data for the page are checked as strictly as any other type's.
- Interface: `ganttScene`, a `SceneType`. `readPlan(text): Result`-like `{ ok, value }` in `plan-data.ts`, which imports nothing by value, and `encodePlan(data)` in `payload/plan-wire.ts`, so it's no public export, which uses it before it encodes with `wire.ts`.
- Behavior:
  - `plan.tasks` match `nodes` one to one, in order. `from` is a day that exists and isn't after `to`. Only a milestone has them equal. `times` decides which of the two spellings of `Day` is allowed, for all of them.
  - Geometry: `routes` is empty. `rows` match the tasks. Each bar is where its dates put it between `left` and `right`, within 1 px, or is the 8 px minimum. Strips don't overlap. `sections` cover the drawing in order without a gap, and hold each task once.
  - `story` is null, `focus` and `transcript` are empty, and `status`, `rows`, `owners` are at rest.
  - The index entry of a plan has `edges: []` and no `outside`, `self` or `same`.
  - `readPlan` refuses an unknown field, a second version, a list over its limit, text over 80 characters, a path that isn't one, `left` not under `right`, and a prototype other than an object's.
  - The five pinned documents don't change.
- Invalid inputs: a flowchart with `plan`; a plan without one; an index with an edge; `count` 61; `2027-02-30`; a time in a plan of days; `today` with one width missing; `__proto__` in the JSON.
- Decisions already made: `Task.changes` and `PlanRow.changes` are checked now, because no later lane owns this folder. A key date in a plan with times is at its moment, not the middle of a day. Days off in a plan with times are written with times. A line break in a name is a blank in `PlanData`. `readPlan` gets text, so a prototype can only be a `__proto__` key.
- Mutations: a task's dates checked for spelling but not against its bar; a gap between two sections accepted; `readPlan` that drops an unknown field instead of refusing it.
- Done when: the listed tests pass, `node scripts/bundles.mjs` passes, and the bootstrap is at most 35,840 bytes gzip.
- Review: lane. It is the published format.

### Phase 2: A task leads to what it changes

Demo: `Examples/plan.md` has its `%%@changes` lines again. Build it into a page with no script at all. "Changes Payments and Card provider →" is under the task in blue. Clicking anywhere on the task goes to the shop's drawing, and the browser's Back returns. Rename `payments` in the shop, and the plan follows.
Depends on: phase 1

The scaffold puts the `%%@changes` lines back into `Examples/plan.md`, adds the stubs of this phase, and moves `buildRoot` into `publish/root.ts` without changing it. `tests/gantt-fixtures.mjs` has `linkedPlan`: the ten tasks with the mock's four "Changes" lines, and `ties` that link three of them and leave the fourth without a figure. No stub is called, so every other document compiles and publishes as before.

Red until the lanes land, all in `tests/gantt.test.mjs`: "the example draws a plan and the shop it is about" (lane a), "its tasks lead to the shop from both drawings and from the text" (a, b and d), and "a new name for a part of the shop reaches the plan" (a and c).

Lanes a and d start together. Lane b can make its first commit, the split, at once, and needs a and d for the rest. Lane c starts when a has merged. Tests and code of a lane go to separate agents, tests first, as in phase 1.

Test cases:
- The example's two tasks link to the figure of `shop`, whether the shop comes before or after the plan and with any text between.
- Every row of the table of errors gives its code, message, repair and range.
- `:24d` gives the whole line back with an ID, in the words the author wrote, and pasting that line works.
- `shop.payments.retries` alone opens `shop.payments` and says "Changes Retries in Payments". With `shop.orders` it opens `shop` and says "Changes Payments and Orders", and the text version says "Changes Retries, inside Payments, and Orders."
- `shop` alone says "Changes Online shop".
- A group is a target, also one with a diagram inside. So is a state, a table, a class and a participant.
- A path to a neighbor in `shop.payments` names `shop.bank`.
- Deleting Payments makes the plan report an error, and the shop still draws.
- Two diagrams called `shop` are fine until a task points at one, or until one is a plan that says what it changes.
- A plan inside `shop.launch` can point at `shop.payments`.
- A shop whose layout fails leaves the plan's words without a link or an arrow, and one `W_LINK`.
- A shop that lays out and then can't be written leaves the plan without a link to it. A plan that can't be written a second time keeps its first drawing, with the diagnostic.
- Renaming a label in the shop changes `ties`, and editing anything a reader doesn't see in the plan doesn't.
- `progress.ready` gets a plan without links, and the finished publication has them.
- With `remarkRelay`, the links are in the page. A site that gives Relay the plan without the shop gets the error for a name no diagram has, and its build stops.
- A figure's links stay out of the tab order in the drawing, and the text version has the same link once.
- Renaming `payments`, from the shop or from `%%@changes`, edits both runs. Renaming a task edits its declaration, `after`, `until`, `click` and `%%@changes`. A name Mermaid can't read is refused.
- An error in a run the rename doesn't touch doesn't stop it. An error in the plan does.
- A document without a plan publishes the same bytes. The five hashes don't change.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/markdown/, src/source/commands.mjs, src/source/arguments.mjs, src/source/scanner.mjs, src/source/graph.mjs, src/source/parse.ts, src/source/letters.ts, src/source/gantt/, src/source/mermaid/gantt.ts, Language.md, tests/gantt-changes-regressions.test.mjs | contracts, src/paths.ts | tests/gantt-changes.test.mjs, tests/gantt-source.test.mjs, tests/markdown.test.mjs, tests/same.test.mjs | codex | merged | deliver/mermaid-run-4-2a | every error in the table, word for word |
| b | M | src/publish/, tests/gantt-links-regressions.test.mjs | contracts, src/plan-words.ts | tests/gantt-links.test.mjs, tests/publish.test.mjs, tests/published.test.mjs, tests/site.test.mjs | opus | merged | deliver/mermaid-run-4-2b | links on a page without scripts, other documents unchanged |
| c | M | src/author/, src/source/mermaid/ids.ts, tests/gantt-rename-regressions.test.mjs | contracts, src/markdown/document.ts | tests/gantt-rename.test.mjs, tests/rename.test.mjs, tests/author.test.mjs | codex | merged | deliver/mermaid-run-4-2c | a rename follows in every run |
| d | M | src/render/, src/plan-words.ts, src/layout/gantt-wide.ts, src/layout/gantt-phone.ts, src/layout/gantt.ts, DESIGN.md, tests/gantt-changes-render-regressions.test.mjs | contracts, src/payload/plan-wire.ts | tests/gantt-changes-render.test.mjs, tests/gantt-layout.test.mjs, tests/gantt-render.test.mjs, tests/gantt-sections.test.mjs, tests/plan-words.test.mjs | opus | merged | deliver/mermaid-run-4-2d | rows match the mocks, linked and not |

Scaffold: b4bde66
Tag: mermaid-run-4-phase-2

#### Lane 2a brief

- Goal: `%%@changes` becomes `Task.changes`, or an error at the exact word.
- Interface: `ParsedView.requested` for lanes b and c. `resolveChanges(roots, fences, report)`, called by `compileDocument` after the loop that sets `root.index` and before `freeze`. `closest(name, names): string[]` in `markdown/closest.ts`, on top of `changesBetween` in `source/letters.ts`.
- Behavior, while the chart is read. These errors are thrown, so the plan isn't drawn, as for any broken command:
  - The task is `ref(0, true)`, which also adds it to `mentions`. When no ID matches, a task without an ID whose name on one line is the quoted text gives "This task has no ID." Any other gives the unknown task's message, as now.
  - Paths are read with `names(n)`. A path is compared by its stored form, so `shop."payments"` and `shop.payments` are the same.
  - Look for the seventh path before anything about the paths themselves. The order after that is the order in the source.
  - `requested` is built in `project()` with every range through `locate`. The segments don't go on `actions`, because `mentionsIn` would then take them for parts of the plan's own run.
  - The finished line is the author's own: the name, the tags, the new ID, a start and the end. `:24d` has no start, so it becomes `after` the task above, or that task's end as a date in the chart's own format when it has no ID. `:crit, 2027-01-04, 5d` becomes `:crit, cut, 2027-01-04, 5d`. The repair has no full stop, because it's pasted.
  - The new ID is the first word of the name in small letters without punctuation. When it's taken, a tag, `after`, `until`, or has anything but letters, digits, `_` and `-`, it's `task1`, `task2` and so on.
- Behavior, once all roots are there. These are reported, so the plan is drawn without that line, and its fence keeps `selected`:
  - One error for each command, the first in this order: no name for the plan, a diagram inside, a `click`, then the paths from left to right, and last the parts of two systems.
  - The plan has no name when its root has no `index`. A plan inside a part of an unnamed diagram has one, so it's allowed.
  - A target is a root whose `%%@view` is in the source (`views[0].pathRange`). `diagram.orders` names nothing.
  - A path is followed through `root.views` by its longest view, and its last ID is a node or a group there. A group with an ID Mermaid or Relay chose is no such part.
  - A borrowed part is a node with `outside` or `self`. `original()` in `same.mjs` finds its home, and is exported for that.
  - A diagram that failed isn't in `roots`. Look in the fences with disposition `error` for its `%%@view`, through `outerSource`, and for a broken view further in as well. The message names the longest path that failed.
  - `view` is the longest view that holds every path, compared by ID and not by letters: `shop.pay` doesn't hold `shop.payments`. `parts` are the next ID of each path below it, each once. A path that is the view itself adds no part.
  - Names are `oneLine` of the label, or the ID when the label is empty. `place` is left out when `view` is the root's own and there are parts.
  - Close names are the parts of the view that was reached, at most three, none further than half the letters of the wrong ID. With none, the first three in the source.
- Entry points: `argumentsFor`, `refuseUnknown`, `parseCommands`, `unique`, `project`, `compileDocument`, `group`. `toView` copies a fixed list, so `requested` never leaves.
- Invalid inputs: `%%@changes` alone; a path of one ID that is a part; `shop.`; `shop..orders`; an ID in quotes with a dot; seven paths of which the third is wrong; a plan above, below and inside its target; a target in a list or a quote; CRLF; two unnamed tasks with one name; a plan that names a part of itself; `%%@changes` in all five other types.
- Decisions already made: an error in one command doesn't stop the others in the same chart. `compile` and `parse` accept the command and leave `changes` out. A part and something inside it can both be named: the drawing says the part once.
- Mutations: the plan resolved before a shop that comes later; the first of two `shop` diagrams taken; the range of the command given in place of the path's; the seventh path accepted; `shop.payments` held to be inside `shop.pay`.
- Out of scope: figure IDs, links, rename. Don't touch `src/payload/`, which checks `Changes` already.
- Done when: the listed tests pass, and Language.md has the command, its limits and its errors, and no longer calls it unavailable. The test "%%@changes waits for a later version" in `tests/gantt-source.test.mjs` goes away with the refusal it covers. `node scripts/bundles.mjs` passes.
- Review: lane. It's syntax authors write.

#### Lane 2b brief

- Goal: every task leads to the figure it names, on a page with no script.
- Interface: `arrange`, `write`, `Ties`, `tiesBetween`, `tiesText`, and `ties?: string` on `PreparedRoot`. It calls `figure(…, ties)` from lane d.
- Behavior:
  - The split of `buildRoot` is the first commit, alone, with `tests/publish.test.mjs` and `tests/published.test.mjs` green. `arrange` compiles the scenes, decides which views can be reached and gives advice about fit. `write` makes the HTML and the index.
  - `assembleParsed` writes each root once without ties and gives it to `ready`. When the queue is empty it asks `tiesBetween` for ties and writes only those roots again. No tie at all ends there.
  - Look the target up by its root and then its path. The root is the one whose `views[0].path` is the first ID and which has a `pathRange`.
  - A plan and its target can be in one root. The link then goes to another figure in the same section, and the root is written again once.
  - `links` has every task with `changes`, in the order of the plan. `figureId` is left out when the view has no HTML, and that is when `W_LINK` is given, with severity `warning` and stage `render`.
  - The range for `W_LINK` is `requested` of that task on the parsed view, its first path.
  - `tiesText` has the ties by view, in the order of the views, and the words from `changesWords`. Two builds that differ only in figure IDs give the same text.
  - A `signal` that's aborted between the first and the second writing gives `E_CANCELLED`.
- Entry points: `assemble`, `assembleParsed`, `prepareDocument`, `remarkRelay`, `Progress` in the reader, `summarize` in the author entry.
- Invalid inputs: a plan that isn't drawn itself, which gives no `W_LINK`; two plans with a task `provider`; two plans called `plan`; a shop that lays out and can't be written; a second writing that fails; `instanceId` set and not set; a document with only a plan.
- Decisions already made: the HTML is written again and never edited. The first HTML stays when the second fails. A figure keeps its ID through both.
- Mutations: `ready` called twice for a plan; a link to a view that was laid out and never written; `fitWarning` given twice; a figure ID in `tiesText`; ties kept from another plan's task with the same ID.
- Out of scope: the markup of a row, the page's script, `Planned`, `src/reader/`.
- Done when: the listed tests pass, the five hashes hold, and the page of `Examples/plan.md` was opened in a browser with scripts off: both tasks go to the shop, and Back returns.
- Review: lane. It's the published page.

#### Lane 2c brief

- Goal: a new name reaches every diagram that uses it, or nothing changes.
- Interface: `changesMentions(document, run)`. `partAt` and `renamePart` keep their signatures.
- Behavior:
  - `changesMentions` reads `requested` of every plan, also one in `run` itself, whose first ID is `run.path`. The first ID names the diagram and isn't a mention. Every ID after it is a mention of a part in the view the path has reached, with syntax `command` and the same `part` as in `mentionsIn`.
  - `partAt` on such an ID gives the index of the run that has the part. On the task it gives the task in the plan's run, which already works through `mentions`.
  - `renamePart` adds these mentions to the family and compiles once. It then compares every run it edited, and the run of the part.
  - Compare by the index of the fence and not by its offset. A plan above the shop moves the shop when its line gets longer.
  - `meaningOf` compares `plan` too: tasks with their new IDs, dates, marks, markers and days off. Without `changes`, whose words come from the other run. It compares `requested` instead, spelled with the new name.
  - An error in the run, or in a fence that would be edited, stops the rename and is what's returned. A plan that didn't compile has no view to ask, so look in its fence for a `%%@changes` line with a path that starts with the run's name.
  - `badId` has no case for `gantt`, so a new task ID meets the flowchart's rule: `end`, `click` and `style` are refused though Mermaid takes them, and `done`, `crit` and `a,b` are refused for the wrong reason. Send it to `refusal(name, 'gantt')`.
  - `refusal` also refuses an ID with a blank, because `until a b` is two tasks: "A task ID can't have a blank in it."
  - `ViewSummary.type` gains `gantt`, so `describe` says "10 tasks".
- Entry points: `partAt`, `mentionsIn`, `checkMentions`, `spellMention`, `spellingAfter`, `verify`, `changedView`, `fencesOf`, `recompile`.
- Invalid inputs: `end`, `click`, `style` (taken); `done`, `crit`, `a,b`, `a b`, an empty name, `été` (taken); an ID another task has; a new name for Payments that needs quotes in the path; a part named at two depths of one path; a plan before, after and inside the shop; two runs called `shop`.
- Decisions already made: a diagram's own ID still can't be renamed. The edits are in source order across runs. Tasks count in the total of parts, as states do.
- Mutations: a rename that edits the plan and doesn't check it; a plan with an error left with the old name; a date that changes unnoticed; the shop looked up at its old offset; a second run with a part of the same name edited too.
- Out of scope: the editor's own commands, which phase 5 checks.
- Done when: the listed tests pass, and renaming `payments` in `Examples/plan.md` from the shop, from the inner diagram and from `%%@changes` gives the same text.

#### Lane 2d brief

- Goal: a task that leads somewhere looks like it, and one that doesn't says so without looking like a link.
- Interface: `figure(…, ties)`. It throws on ties in the scaffold.
- Behavior:
  - The addresses are `'#' + figureId` for each entry of `ties.links` that has one. `data-relay-to` is `to`.
  - Linked: the row's `<a>` as in the contract, "Changes … →" in `action`, weight 650. The arrow follows the last word after a fixed blank. Unlinked: `<g data-task="provider">` with the words in `muted`, the same weight, no arrow. A task without `changes` has neither element.
  - The words take the same place with and without the arrow. `wrapChanges` keeps the room, so nothing in layout has to change for it.
  - The focus ring is 2 px in `action` around the whole row, also in a section that opens. On hover the "Changes" line is underlined and nothing moves. Both are in `figure.css`, for the rows of a plan only.
  - The text version puts the link around "Changes Payments and Card provider" and keeps the full stop outside. Unlinked, the same words are plain. `describe`, which writes the description of a drawing, has only the words.
  - A path further in than its part is said as "Retries, inside Payments,": "Changes Retries, inside Payments, and Orders." The new words are in `plan-words.ts` beside `changesWords`, which stays as it is for the drawings.
  - `figure()` writes `<script type="application/json" data-relay-plan>` after `figcaption`, encoded with `encodePlan`. `tasks` has every task with `changes`, linked or not, and `when` from `dateWords`. `today` has `first` and `last` of the drawings and the edges of both, and is left out for `today: false` or `without`. A plan with neither tasks nor `today` gets no script.
  - `PlanData.title` is empty when the view's title is "Plan", which is what a plan without a title is called.
- Entry points: `figure`, `renderFigure`, `sectioned`, `relations`, `describe`, `planEntries`, `types` in `svg.ts`.
- Invalid inputs: ties for a task that isn't there; a figure ID at its longest; "Changes" on two and three lines at 328 px; six parts; a name with `<` and `&`; a name in Arabic; a linked task in a closed section; a task with a subtitle and "Changes".
- Decisions already made: `renderSvg` and `renderSheet` draw the unlinked look. A linked task never has a diagram inside or an `href`, because the payload refuses both. The numbers in `linkedPlan` are the mock's. Layout's own row with "Changes" is 48 high and the mock's is 46, because all of layout's lines are 18 apart.
- Mutations: the arrow left on a task that leads nowhere; a hidden link that can still be reached with Tab; the text version's link missing or there twice; a click on the bar or the empty strip that does nothing; a script without the unlinked task.
- Out of scope: what a click does with scripts, tags, today's line. Don't change `render/drawing.ts`.
- Done when: the listed tests pass, screenshots of `linkedPlan` at 1088 and 328 px, light and dark, were compared with `gantt.html` and `gantt-dark.html`, DESIGN.md says what is built, and the bootstrap is no bigger than 35,806 bytes.

### Phase 3: Arriving and returning

Demo: open the built page of `Examples/plan.md`. Click "Move to the new card provider". The shop has two tags and the line above it. Open Payments, come back up, press "Return to Checkout rebuild". Do it again with Enter and the browser's Back, and on a phone in the middle of the shop's story. Today's line is there when the plan covers today.
Depends on: phase 2

The scaffold adds `Examples/plan-long.md`, the mock's 26 tasks with a separate shop that has a story, a state diagram, a sequence and tables, and `tests/gantt-page.mjs`, which builds a page from a document, opens it in a column of a given width at a given time and place, and says what's in sight, what has the focus, how far the page is scrolled and what history holds. It also has the files two lanes share, and enough wiring that a click opens the view, starts a visit, and calls every other file. Nothing else shows yet: no line, no tag, no focus, no scroll, no entry.

Test cases, each in one file:

| | Case | File |
| --- | --- | --- |
| 1 | Clicking the name, the bar or the empty strip arrives. So do a tap, Enter on the row, and the link in the text version. The line has the focus and is at the top of the window | arrive |
| 2 | The words of the line are exactly the example's. Without a title the button says "Return to the plan". "in Orders" follows the parts when the view is inside another | arrive |
| 3 | Only the named parts have a tag | tags |
| 4 | Returning by the button, and by the browser's Back, puts focus on the task and the row at the same height in the window, with the ring to see. Opening Payments in between changes neither. From the text version it's the link there | return |
| 5 | One jump adds one entry to history, and "Return" leaves none ahead of the reader but Forward. Forward arrives again | return |
| 6 | A state a router stored in `history.state` is still there after the jump, and the address is the same | return |
| 7 | Two jumps in a row, then Back twice: the second task, then the first. Forward twice arrives at each | return |
| 8 | A router that pushes an entry during a visit, with or without a copy of our state, and one that replaces ours: Back never jumps to a task the reader didn't come from | return |
| 9 | Back after a reload, and Back after the article was destroyed, move nothing and throw nothing | return |
| 10 | A view that can't be opened leaves no line, no tag, no focus and no entry, and the plan still works | arrive |
| 11 | On a phone a story in the middle of a step pauses, shows the full map and says "Continue". Each name in the line scrolls to its part and focuses its button, also after the reader opened another view | arrive |
| 12 | A story that never started still says "Play from start" | arrive |
| 13 | On a phone, returning to a task in a section the reader closed opens it first | return |
| 14 | A task that changes a part inside Payments and nothing else arrives inside Payments, and the shop's own Back goes to Shop. So it does when the reader had Orders open | arrive |
| 15 | Up there Payments has the tag. In a view that holds none of the parts there's no tag | tags |
| 16 | A tag covers no name and no arrowhead, for one part of each of the five types at 1088, 768 and 328 px, and with a group | tags |
| 17 | A tag follows its part when the story plays, the window changes, the map scrolls and the theme changes. It hides when a step crops its part out | tags |
| 18 | Two plans that lead to one shop: the second arrival replaces the first, and leaves one line | arrive |
| 19 | Two hosts on one page don't disturb each other: a return goes to the plan of its own host, also when both plans have one name | return |
| 20 | A plan inside the shop arrives, tags, and returns by the button and by Back, in one explorer | return |
| 21 | A task whose target isn't on the page looks like one that leads nowhere, in the drawing and in the text version, and Tab passes it. A click while the target has no session follows the plain link. A click with Ctrl or the middle button is the browser's | arrive |
| 22 | Opened on 19 January 2027 the ten-task plan has today's line in the middle of that day, at both widths, on each strip of a phone. On 14 February it's in the right place too. On 3 January and 15 February there's none. After midnight in Tokyo it's Tokyo's day, also in a page that stayed open | today |
| 23 | Today's name never touches a marker's and stays inside the drawing, and nothing moves when it appears. `todayMarker off`, `MM-DD`, print and a page without scripts have none. A plan with times has it at the reader's time | today |
| 24 | With reduced motion the page is there at once, and otherwise it scrolls | arrive |
| 25 | In Read, editing only the plan or only the shop, and then the other, several times in turn, leaves working links and the shop's story where it was. So it does with two plans that both have a task `provider`. An open visit survives an edit of the plan | reader |
| 26 | A first render in Read has links only when its last diagram is there, and then the open sections and the focus are as the reader left them | reader |
| 27 | In VS Code's panel the button returns, history isn't touched, and an edit clears the line and the tags | reader |
| 28 | Damaged `data-relay-plan` leaves the plan readable with plain links. A blocked script file does too, and says so as for other types | arrive |
| 29 | Destroying the article removes every row, tag, line, today's line and listener, and puts back a link that was taken off | return |

The files are `tests/gantt-arrive.test.mjs`, `gantt-return.test.mjs`, `gantt-today.test.mjs`, `gantt-tags.test.mjs` and `gantt-reader.test.mjs`.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/player/gantt.ts, src/player/gantt-arrive.ts, src/player/gantt-line.ts, src/player/gantt-visit.ts, src/player/gantt-rows.ts, src/player/gantt-lead.ts, src/player/gantt-shown.ts, src/player/gantt.css, tests/gantt-arrive-regressions.test.mjs | contracts, src/explorer/targets.ts, src/explorer/index.ts | tests/gantt-arrive.test.mjs, tests/explorer.test.mjs | opus | merged | deliver/mermaid-run-4-3a | arrives in every type, by mouse, touch and keyboard |
| b | M | src/player/gantt-return.ts, src/player/gantt-today.ts, tests/gantt-return-regressions.test.mjs, tests/gantt-today-regressions.test.mjs | contracts, src/plan-dates.ts, src/render/gantt-bars.ts | tests/gantt-return.test.mjs, tests/gantt-today.test.mjs | codex | merged | deliver/mermaid-run-4-3b | focus, scroll and history as before the jump |
| c | S | src/player/gantt-tags.ts, src/player/gantt-tags.css, DESIGN.md, tests/gantt-tags-regressions.test.mjs | contracts, src/render/parts.ts | tests/gantt-tags.test.mjs | opus | merged | deliver/mermaid-run-4-3c | no tag covers a name or an arrowhead |
| d | M | src/reader/, apps/vscode/src/panel.mjs, apps/vscode/src/worker.mjs, apps/site/mount.mjs, Architecture.md, Apps.md, tests/gantt-reader-regressions.test.mjs | contracts, src/publish/root.ts, src/player/gantt-lead.ts | tests/gantt-reader.test.mjs, tests/reader.test.mjs, tests/vscode.test.mjs, tests/site.test.mjs | codex | merged | deliver/mermaid-run-4-3d | links hold after every edit |

Scaffold: b83071f
Tag: mermaid-run-4-phase-3

Tests: Codex writes those of lanes a and c, Opus those of b and d.

A lane is red for what another one still has to do. Land a first. Before that, b can go back with the browser and sees the drawn link get the focus, but has no button, no row and nothing to press in case 20. c has tags as soon as it writes them, because a click already starts a visit. d has everything but the line. After a, the order of b, c and d doesn't matter. If a lane needs a change in a file it doesn't own, it says so in its report.

For the test writers:

- `tests/gantt-page.mjs` has the page. `open` takes `column`, `now`, `timeZone`, `reducedMotion`, `colorScheme`, `touch`, `scripts`, `missing` and `mount`. `follow` clicks a task, `settled` waits for scrolling and zooming to end, `reader` says where the reader is, `returnOn` comes back to the tab at another time. It mounts with `relay-diagrams/bootstrap`, so it isn't Read. For Read and VS Code, `tests/reader.test.mjs` and `tests/vscode.test.mjs` show how.
- `reducedMotion` is `reduce` unless a test asks for something else. A story has no "Continue" and no "Play from start" then, so cases 11, 12 and 24 need `no-preference`.
- Only the date is fixed. Timers run, so a story plays.
- `Examples/plan.md` ends in January and its chart on 31 January. The ten-task plan with its chart to 14 February is `plan` in `tests/gantt-fixtures.mjs`. Its source needs `%%@relay 1` after the first line to be drawn, and `%%@view` and `%%@changes` lines to lead anywhere.
- In `Examples/plan-long.md` `provider` tags two parts of a story, `refunds` arrives in a state diagram inside the shop, and `carts` and `email` tag parts next to arrows. Tables and messages are inside it too, at `shop.history` and `shop.payments`. No task there names a table, so write a small document for that, and for class diagrams.
- Write a height as a literal or compare two measurements of the page. Never compute it with `place`.

#### Lane 3a brief

- Goal: a reader who follows a task sees the system it changes, with one line that says why they are there.
- Interface: `rows`, `rowOf`, `arrive`, `line`. `lead`, `leadsTo`, `openMap`, `shownDrawing`, `partIn`, `start`, `end`, `current` and `planOf` are written, and three lanes use them. Change what they do only for a bug, and never their signatures.
- Behavior:
  - `arrive` follows the steps under "Arriving". The scaffold has 1, 4, 7 and 8. It returns true once it has a session, also when the view fails, so the browser never adds an entry of its own.
  - What `arrive` gives `start` as `close` removes the line and the tags. Call `end` before the new line goes in, or two lines stand in the root while the view opens.
  - `rows` puts one `<a class="relay-row">` in `.relay-map` for each linked task, with the `href`, `data-task` and `data-relay-to` of the drawn link and the name "Move to the new card provider, changes Payments and Card provider". It has the box of the row's `.relay-ring`. It isn't a `.relay-enter`: that class takes the pointer, colors the row on hover, and the plan's design only underlines the words. The drawn link gets every click, and the row is there for Tab, because the drawing is `aria-hidden`.
  - `data-relay-to` on the row lets `relink` move it along with the others. So never keep an address in a variable. Read it from the link.
  - Place the rows with a `ResizeObserver` on the map, which also sees a section open. A row in a closed section is hidden.
  - When a linked figure isn't on the page, `rows` calls `lead(link)` for the drawing, the row and the text version. Ask while placing, and only when the plan itself `isConnected`: Read mounts it before it's in the page. The cleanup puts back what it took off, unless `relink` gave the link another address since.
  - `rowOf` opens the section, places the rows at once and returns the row. In the scaffold it returns the drawn link.
  - Scroll with `scrollIntoView`, so a site's `scroll-padding-top` counts.
  - `gantt.css` is written from the mock. Compare it with `mocks/032/gantt-arrive.html` and its dark one at 1088 and 328 px. The rules for `[data-today]` in it are for lane b.
- Entry points: `gantt`, called by `staticMap` for every plan that is shown, also inside an explorer; `loadPlayers`; `registerStill`.
- Invalid inputs: data that `readPlan` refuses; a task without a link; a link whose figure is gone; a figure without a session; a root whose explorer failed; a name with `<`, a quote or Arabic; six parts; a task that names only a view, so its line has no part to press.
- Decisions already made: the text version's link arrives too, and the way back leads to it. When the arrival's view is open already, its own trail stays as it is. The zoom that `open()` plays inside one explorer stays.
- Mutations: `preventDefault` on a click with Ctrl; a story left playing; `.relay-scope` pressed when it already is; the whole map left cropped; a view opened directly, so its Back leads to Orders; the line put in after the view and pushed down the zoom; the plan's cleanup ending a visit inside one explorer; a row still there in a closed section; a link kept without a target; a line left behind by a view that failed.
- Out of scope: history, tags, today's line, DESIGN.md. Give lane c the sentence it should change.
- Done when: the listed tests pass, the pictures were compared with the mocks, the explorer's tests pass, and the bootstrap is no bigger than 35,806 bytes.
- Review: Codex, on the order of the steps, two arrivals in a row, and what is left behind after each way a visit ends.

#### Lane 3b brief

- Goal: whichever way the reader goes back, they are where they left. The plan shows what day it is for them.
- Interface: `leave`, `back`, `watch`, `today`.
- Behavior of the way back:
  - The table under "History" is the rule. Keep the departures of this load in a list by their number. A jump from entry 1 drops everything after it, as the browser does.
  - `leave` does nothing when the plan is in `[data-relay-history="off"]`, or when `history.state` holds something that isn't an object. `back` then returns directly.
  - `back` calls `history.back()` only when the current entry is that of the open visit. The rest happens in `popstate`.
  - To return: `end()`, then `planOf`, `open()` of its view, `rowOf`, focus without scrolling, and `scrollBy` with `behavior: 'instant'`, because a site can have smooth scrolling in its CSS. Then look whether the row is in sight, as under "History", which also says what `scrollRestoration` and a copied state need. When `planOf` finds nothing, stop after `end()`.
  - `at` changes with every `popstate` that is ours, also when the visit is gone, or the next Back is taken for a Forward.
  - `watch` is called by each plan that is shown and keeps one listener, as under "History".
- Behavior of today:
  - Take the reader's local year, month and day, make that a day in UTC, and place its middle between `first` and `last` on the edges of that drawing. `last` is the end of the last day, so nothing is drawn from there on. In a plan with times, `first` has one, and the line is at the reader's local hour and minute.
  - `<g data-today="name" data-y>` gets a `<text>` at that baseline. Each `<g data-today="line" data-top data-bottom>` gets a `<path>`. The scaffold added those three attributes, because an empty group said nothing about where it is. `gantt.css` has the colors.
  - The name is centered on the line. Next to an edge it starts or ends there, so it stays in the drawing.
  - Draw again on `visibilitychange` when the day has changed.
  - Import `readDay` from `plan-dates.ts`. Nothing from the bootstrap.
- Entry points: `gantt.ts` calls `today` and `watch` for each plan that is shown, and `arrive` calls `leave`. Forward goes through `arriveAgain`.
- Invalid inputs: `history.state` as `null`, a string, or an object with a `relay` of someone else; a departure whose plan is gone, was built again, or is in another view; a task that isn't in the new plan; a clock on the day a zone changes its hour; `first` in the year 100.
- Decisions already made: Back from a second arrival goes to the second task without a line in the shop. Return without an entry of ours leaves the entries as they are.
- Mutations: focus given with scrolling, which moves the page before the scroll is put back; `replaceState` that drops the router's own state; `at` left alone when nothing is found; an entry from before a reload taken for ours; `history.back()` on a router's entry; the listener gone while the plan is hidden; today from UTC; today at midnight instead of the middle; a line on the day after the last.
- Out of scope: the button and the row, which are lane a's.
- Done when: the listed tests pass with lane a merged, focus and scroll are the same to the pixel, and what a page loads for a plan stays under 6,240 bytes, which leaves lane 4c its 400.
- Review: Opus, with a router in mind.

#### Lane 3c brief

- Goal: the parts a task changes are marked, and every name can still be read.
- Interface: `place`, a function of rectangles with a table of cases, and `tags`.
- Behavior:
  - The five steps under "Tags", 82 by 22. The same list again without `others`, then the first place.
  - `tags` takes the paths of `visit.task`, keeps those inside the open view `root.dataset.relayPath`, and tags the first ID after it, once for each. IDs in a path are escaped, so decode them.
  - `partIn` gives the outline. `words` are the rectangles of every `text` in `shownDrawing`, and the pinned names of a wide sequence on a phone. `ends` are the `[data-terminal]`. `others` are the `.face` of the other `[data-node]`, but not for a group's own parts. Leave out what has no size.
  - Each tag already placed counts as words for the next.
  - A tag is `aria-hidden`, in `.relay-map`, with its place measured from the map's own scroll. It has the word "Changes", 13 px, 650. The pointed edge, the dot and the outline in `paper` are in the mock, and `gantt-tags.css` has only its box.
  - Colors come from variables, so a change of theme needs no code.
  - No size, or outside the drawing: no tag. A step on a phone crops by changing the `viewBox`, so a part can have a size and be outside.
- Entry points: `arrive` calls `tags` after `start`, and the visit's end calls what it returns. It has to work when the root is gone by then.
- Invalid inputs: a task that names only a view; a part that isn't drawn; an ID with a dot or a quote; a part at each edge; six parts next to each other; a map that scrolls both ways; a drawing narrower than a tag and a half.
- Decisions already made: 303 parts were tried, and each had a free place at step 5 or earlier. Groups weren't in that trial, so begin with one: `partIn` gives a group's outline, and its name is inside.
- Mutations: a tag placed once and never again; one left on the view before; two tags on one place; words measured in the drawing that isn't shown; a tag under the pointer, so Payments can't be opened; a part inside Payments tagged as its neighbor.
- Out of scope: the line and its names.
- Done when: the listed tests pass, a script placed tags on every part and group in `docs/`, `Examples/` and the landing page's diagrams at 1088 and 328 px and found none on a word or an arrowhead, the pictures were compared with the three mocks, and DESIGN.md says that arriving, the way back and today's line are built.
- Review: Codex, on `place`.

#### Lane 3d brief

- Goal: links and stories survive every edit, in Read and in VS Code.
- Interface: `relink(host)`, called by `session.ts` at the end of `replace`, once the new article is in the page.
- Behavior:
  - The table under "The reader". `relink` is a module of its own, because `session.ts` has 449 lines. It may be better to take `matches` and `identity` out of it as well.
  - `lead` in `player/gantt-lead.ts` changes a link: its address, the arrow and the look. Use it for every link. It can take a link off and put it back.
  - Match on the whole path, never on the ID, the hash or the place in the document. Take figure IDs from the indexes in the page and not from `Article`.
  - `matches` needs three answers: the same element can stay, the same source but other `ties`, or changed. The second one gets the old `position()`, the open sections and the focus.
  - `data-relay-history="off"` goes on the panel's `<main>` in VS Code, before it's mounted.
  - In `Architecture.md`, "Leave the host's URL and browser Back behavior alone" becomes: leave the URL alone, and add one entry for a jump from a plan, unless the host says no. Say in `Apps.md` how a host says it.
- Entry points: `mountReader`, `update`, `ready`, `replace`; the panel's `show` and `mount`; the site's `mount.mjs`.
- Invalid inputs: a shop that breaks and is repaired; a plan that breaks; a renamed view; two plans; a plan above and below its shop; a cancelled render; an edit while a story plays; a document that only changes its prose; two readers on one page.
- Decisions already made: `src/reader/bootstrap.ts` doesn't grow, because the bootstrap has no room. `worker.mjs` and `mount.mjs` probably need no change: a click asks for sessions when it comes, so mounting root by root works. Leave them if a test shows that.
- Mutations: `relink` that compares hashes instead of paths; `ties` left out of `matches`; an early copy kept without links; a story sent back to its start; `used` pointing at a copy that is gone; a section closed again; a tag left in a stale preview; one reader pointing at the figures of another.
- Out of scope: what a click does. Exports stay the same.
- Done when: the listed tests pass, 20 edits in turn in Read on `Examples/plan-long.md` leave every link on a figure that is there, and `npm run build:web` works.
- Review: Opus, on `replace`.


### Phase 4: The way back

Demo: open the shop first, then Payments. Below its drawing: "Planned: Move to the new card provider, 11 to 22 January". Clicking it goes to that task in the plan, and the browser's Back returns to the line. A document with only the shop is the same as before, to the byte.
Depends on: phase 3

The scaffold has the types, the wiring, the look and stubs, so nothing shows yet. `tests/planned-fixtures.mjs` has a shop with one, two and five planned tasks, each as a document and as the `Planned` lists its views get.

```ts
// contract.ts
/** One task that will change a view, or a part of it. */
export interface Planned {
  task: string
  name: string
  when: string
  status?: 'active'
  /** The names of the parts it changes that have no diagram of their own to say it in: "Orders and Email". */
  part?: string
  /** The plan's title. Left out when its author gave none. */
  title?: string
  /** The path of the plan's view. Task IDs repeat between plans, so this says whose it is. */
  plan: string
  /** The plan's figure. Left out when it can't be reached. */
  figureId?: string
}
// publish/links.ts, inside. tiesBetween() already calls it. A view that no task changes isn't in it
function plannedIn(doc: Document, written: Written): ReadonlyMap<Root, ReadonlyMap<string, Planned[]>>
// render/planned.ts. figure() already puts the first between the map and the caption, the second before the steps
export const plannedShown = 3
export function plannedLine(planned?: Planned[]): string
export function plannedRest(planned?: Planned[]): string
// player/gantt-planned.ts. gantt() calls listen() when its code is loaded
export interface Way { back(): void; again(): void }
export function listen(sessions: typeof Sessions): void
// player/gantt-return.ts, after lane 3b. The list of departures holds both
export function leave(from: Departure | Way): void
// reader/planned.ts. session.ts already calls both
export function holdPlanned(element: HTMLElement): void
export function refreshPlanned(kept: HTMLElement, fresh: HTMLElement, focused: Element | null): Element | null
```

- A task is listed in the view of the part it changes. "Planned: Move to the new card provider, 11 to 22 January" is under the drawing of Payments. A part without a diagram inside is named in the view that draws it: "Planned for Card provider: Move to the new card provider, 11 to 22 January". `%%@changes provider shop` alone is under Shop, without a part.
- A view lists a task once. Two parts there without a diagram are joined: "Planned for Orders and Email: …". When a task names the view and a part in it, the view is enough.
- A task that's under way says "Under way:" and "Under way for Card provider:". A done one isn't listed, because it isn't planned any more.
- Up to three in the order of their dates, then "and 4 more in Checkout rebuild", which goes to the first task it leaves out, so the reader reads on from there. When those tasks are in two plans: "and 1 more in Checkout rebuild and 2 more in New warehouse", each with its own way. A plan without a title is "the plan".
- It's a `<div class="relay-planned">` between the map and the caption, tinted and fully outlined, with a `<p>` for each task and ordinary links: `<a data-task="provider" data-relay-to="plan" href="#figure-id">`. It works without scripts.
- The line is text already, so the text version doesn't repeat it. It only has the tasks the line leaves out, in `<ul class="relay-planned-rest">` after what the drawing says and before the steps. Together they name every task once.
- A player keeps the line, because it only replaces the map and the caption. In print it's below the drawing. When a player was running, it's below the caption, because the player prints both from an element of its own.
- With scripts, a click goes to the row: section open, focus on the row, the row in the middle of the window, one entry in history. There's no line above the plan and no tag, and a visit under way ends. Back returns to the link, in the view it's in, at the same height.
- The plan can be inside the system, and then nobody has shown it yet when the link is clicked. So one listener on the document follows these links, from the moment the plan's code is loaded. It stays for as long as the page does, and does nothing on diagrams that aren't mounted.
- An edit in Read never builds a system again because of a planned task. That would end an open visit and pause a story, which phase 3's tests forbid. The reader gives every connected figure an empty line and an empty list before it mounts it, and afterwards only changes what is in them. So planned tasks aren't in `tiesText`, and a root that only has those has no `ties`.

Test cases, each in one file:

| | Case | File |
| --- | --- | --- |
| 1 | One task for Payments is under Payments and in no other view | planned |
| 2 | A part without a diagram is named in the view that draws it. A task for Payments and Card provider is in both views. Two such parts in one view are one entry | planned |
| 3 | `%%@changes provider shop` is under Shop without a part, also with `shop.bank` next to it | planned |
| 4 | One that's under way says so, and one that's done isn't there | planned |
| 5 | The order is that of the dates, across two plans too. Tasks of a plan without years come last | planned |
| 6 | Two plans that change Payments are both there, each with its own way, also when both tasks are called `provider`. When the plans start in different years, every date says its year | planned |
| 7 | A plan that failed to draw is named without a link. When the diagram inside Payments failed, the view around it names Payments | planned |
| 8 | A diagram that no plan changes keeps its bytes next to a plan, and has no `ties`. Neither has a shop that only has planned tasks | planned |
| 9 | The words for one task, for one under way, and with a part, below the map and before the caption | render |
| 10 | Five tasks: three, "and 2 more in Checkout rebuild", and the other two in the text version. The count for two plans, and for one without a title | render |
| 11 | A screen reader hears each of five tasks once | render |
| 12 | A name with `<`, a quote or Arabic is shown as written | render |
| 13 | A task whose plan isn't on the page is words without a link | render |
| 14 | At 328 px a long name wraps inside the outline, and nothing makes the page scroll sideways | render |
| 15 | Without scripts the link goes to the plan. In print the line is there, before and after a player started | render |
| 16 | On a phone a click opens the task's section and focuses the row in the middle of the window, with one entry in history, no line above the plan and no tag. "2 more" goes to the fourth task, and a link in the text version works too | page |
| 17 | Back returns to the link in Payments at the same height, with the ring to see, also when the reader has opened Shop meanwhile. Forward goes to the row again | page |
| 18 | From a task to the shop, and from the line there to another task: the visit's line is gone. Back twice is at the link, then at the first task | page |
| 19 | A plan inside the shop that nobody has opened yet: the click opens it in the same explorer, and Back returns | page |
| 20 | A click with Ctrl is the browser's, and so is one after the article was destroyed. A plan that can't be opened leaves history alone | page |
| 21 | A story in Payments plays with the line under it. It stays through every step, a change of view, and destroying the article | page |
| 22 | In Read, editing a date in the plan changes the words below the shop. A story there plays on, an open visit stays, and so does the focus on the link | page |
| 23 | In Read, a first planned task, the last one done, and a plan that breaks and is repaired bring the line and take it away in the same diagram. It's still right after opening another view and coming back | page |
| 24 | On a first render in Read the line comes with the finished article, and a story that was started plays on | page |
| 25 | A page with `data-relay-history="off"` goes to the row and history isn't touched | page |

The files are `tests/gantt-planned.test.mjs`, `tests/gantt-planned-render.test.mjs` and `tests/gantt-planned-page.test.mjs`. That a document without a plan publishes the same bytes is `tests/published.test.mjs`, and needs no new test. That links hold after every edit is `tests/gantt-reader.test.mjs`. `links` there, and in `tests/gantt-links.test.mjs`, counts only what leads out of a plan.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | src/publish/links.ts, tests/gantt-planned-regressions.test.mjs | contracts, src/markdown/changes.ts, src/plan-words.ts | tests/gantt-planned.test.mjs, tests/gantt-links.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-4-4a | the right tasks under the right views |
| b | S | src/render/planned.ts, src/render/figure.css, DESIGN.md, Language.md, tests/gantt-planned-render-regressions.test.mjs | contracts, src/plan-words.ts, src/render/figure.ts | tests/gantt-planned-render.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-4-4b | reads well at both widths and in both themes |
| c | S | src/player/gantt-planned.ts, src/player/gantt-return.ts, src/reader/planned.ts, src/reader/place.ts, tests/gantt-planned-page-regressions.test.mjs | contracts, src/player/gantt-visit.ts, src/player/gantt-rows.ts, src/player/gantt-arrive.ts, src/reader/session.ts | tests/gantt-planned-page.test.mjs, tests/gantt-return.test.mjs, tests/gantt-reader.test.mjs | opus | merged | deliver/mermaid-run-4-4c | there and back from the system's side |

Scaffold: 88a2575
Tag: mermaid-run-4-phase-4

Tests: Codex writes those of lanes b and c, Opus those of a.

Lanes a and b don't need each other. A page shows nothing until both are in, so all of c is red before that, and c can't start before lane 3b is merged, because it changes `gantt-return.ts`. If a lane needs a change in a file it doesn't own, it says so in its report.

For the test writers:

- `one`, `two` and `five` in `tests/planned-fixtures.mjs` have a `source` to publish and `views`, the lists by path. `shop` is the system alone. The `figureId` in them is made up, so compare without it, or with the plan's own.
- `planned` tests publish with `prepareDocument` and read the HTML. Lane a has no markup before b is in, so call `tiesBetween` from `dist/publish/links.js` as its caller in `prepare.ts` does, and read the lists. `render` tests call `figure()` from `dist/render/figure.js` with `{ planned }`, as `tests/gantt-changes-render.test.mjs` does with links.
- `page` tests open `tests/gantt-page.mjs`. For Read, `tests/gantt-reader.test.mjs` shows how. `Examples/plan-long.md` has planned tasks in the shop, Orders and Payments, and sections on a phone.
- The ring after a mouse click doesn't come by itself, because a browser shows `:focus-visible` only for the keyboard.

#### Lane 4a brief

- Goal: every view says what is planned for it, and nothing else in the document changes.
- Interface: `plannedIn(doc, written)`. `tiesBetween`, `tiesText` and `write` are wired. `addLinks` in `prepare.ts` already writes every root in `tied` again, and `mayHaveTies` already lets it run.
- Behavior:
  - Take every task with `changes` and without `status: 'done'`, in every plan of `doc.roots`, also one without HTML. Its target is `rootOf(doc, changes.view)`.
  - For each of `changes.paths`: a path that has a figure in `written` is a view, so the task is listed there without a part. Otherwise it's listed in the view around it, `parentOf(path)`, with the path's `name` as the part. If that has no figure either, leave it out.
  - One entry for each task in each view, as said above. Join the names with `joined`, each once.
  - `name` is the node's label on one line, `when` is `dateWords(task, plan)`, and `title` is left out when the view is called "Plan", as in `planData`.
  - Sort by `from`. A day without a time comes before one with a time on the same day, and equal ones keep the document's order. A plan with `without` made its year up, so its tasks come after all the others.
  - When a view lists tasks of plans whose first years differ, give `dateWords` `year: true` for all of them. A plan with `without` doesn't count.
- Entry points: `prepareDocument`, the remark plugin, and the reader's worker, all through `assembleParsed`.
- Invalid inputs: two plans with one path; a plan inside the system it changes; a system inside a task of another plan; a path with a dot or a quote in an ID; a target that never got HTML; a plan whose second writing fails.
- Decisions already made: today's date decides nothing. A plan that didn't compile isn't in `doc.roots`, so nothing is planned until it's repaired. An entry has no address when its plan has no figure.
- Mutations: a done task listed; the task ID used without its plan; the order of the document kept; the part named for a view that has a drawing; the view around a failed diagram forgotten; a year a format doesn't have; `ties` on a root that only has planned tasks.
- Out of scope: words such as "Planned for", the limit of three, HTML.
- Done when: the listed tests pass and the five hashes hold.
- Review: Opus, on two plans and on diagrams that failed.

#### Lane 4b brief

- Goal: someone who has never seen the plan understands the line.
- Interface: `plannedLine`, `plannedRest`, `plannedShown`. `figure()` is wired. Both return an empty string for no tasks, or the bytes of every other document change.
- Behavior:
  - One sentence for each task, as above. The link is around the task's name only, and around "4 more in Checkout rebuild".
  - Escape every word and attribute. `data-task`, `data-relay-to` and `href` are as `taskLink` in `gantt-links.ts` writes them. Without a `figureId` there's no `<a>`.
  - Count what is left out by `plan` and not by `title`, because two plans can have one title.
  - `figure.css` has the look. Check it with one, three and five tasks at 1088 and 328 px, in light, dark and with an author's palette, on a figure with and without a preview above it, under the button of a player, and in print. A link's target is at least 24 px high.
  - `:empty` hides the places the reader makes, so write no space into an empty line. A link without an address looks like the words around it, because `relink` can take one off.
  - `DESIGN.md` says what the line looks like and when it's there. `Language.md` says under `%%@changes` what the system shows.
- Entry points: `figure()`. `renderFigure`, `renderSvg` and `renderSheet` have no ties, so they show nothing.
- Invalid inputs: a name of 80 characters without a space; right to left names, where the lead and the dates are English, so put each name in `<bdi>` if the order breaks; 60 tasks for one part.
- Decisions already made: three, then a count. The line isn't inside the caption, because a page's script moves the caption into something that is closed.
- Mutations: the fourth task lost; a task in the line and in the list; `status` ignored; a count without a link; the class name written for no tasks; an ID that isn't escaped.
- Out of scope: what a click does. Which tasks there are.
- Done when: the listed tests pass, the pictures were looked at, and the five hashes hold.
- Review: Codex, on escaping and on what a screen reader hears.

#### Lane 4c brief

- Goal: from the system to the task and back, as easily as the other way.
- Interface: `listen`, `Way`, `leave` with a `Way`, `holdPlanned`, `refreshPlanned`. `scrollTo` in `gantt-arrive.ts` is exported for this.
- Behavior of a click:
  - `listen` keeps `sessions` and adds one click listener to `document`, always the same function, so a second reader or a second article adds none. It takes clicks on `:is(.relay-planned, .relay-planned-rest) a[href]`. The conditions for leaving a click to the browser are those of `followed` in `gantt.ts`.
  - Find the figure in the `href`, its root and the session. If one is missing, let the browser follow the link. Then `end()`, `open()` with the path in `data-relay-to`, and `rowOf` with `from: 'drawing'`. If the view fails, stop, and don't let the browser follow it either. If there's no row, take the map. Focus without scrolling, then `scrollTo(row, 'center')`.
  - Measure the link's place before `end()`, because the visit's line may be above it.
  - Then `leave(way)`, unless the link is in `[data-relay-history="off"]`.
- Behavior of history:
  - Both kinds of jump share lane 3b's one list and its numbers. With a list each, Back over two entries at once would move twice. In `popstate`, a `Way` gets `back()` or `again()` where a `Departure` gets its return or `arriveAgain`. The rest of the table under "History" is the same.
  - `back()` finds the root again, because an edit can have built it anew: in the closest connected element around it, the active root whose path starts with the same name. It opens the view the link was in, focuses the link with the same task and plan, and scrolls by the difference, as lane 3b does. When something isn't there any more, it does nothing.
  - "Return to Checkout rebuild" can't be on the page after such a jump, so `back` of lane 3b doesn't change.
- Behavior in Read:
  - `holdPlanned` adds an empty `<div class="relay-planned">` before the caption, and an empty `<ul class="relay-planned-rest">` in it after what the drawing says, in every figure of a `[data-relay-root]` that hasn't got one. It has to be before `enhance`, because a player puts back the elements it started with.
  - `refreshPlanned` pairs the two kinds in order and moves the new content over with `replaceChildren`. Leave out the copy a player makes for print. `relink` comes after it and gives every link its address.
  - A focused link is replaced, so return the one with the same `data-task` and `data-relay-to`. `copyPlace` needs the same for a shop that is built again for another reason. Today it looks for a `.relay-row`.
- Entry points: `gantt(sessions)`, called by the loader in `playable.ts` and by `session.ts`; `ready` and `replace` in the reader.
- Invalid inputs: a plan that was never shown; a link in a figure on its own; a plan in another host; a router's state that isn't an object; a line that is gone on Back; an update while the page prints; a task that is in the line of two views.
- Decisions already made: a stale preview is a clone of the map, so the line isn't in it, and the shop says nothing while it's broken. A listener that stays on the page is the price of a plan inside the system. An article that has only the system gets no script for this, and its link is an ordinary one.
- Budget: 400 bytes of the plan's script, gzip. The prototype took 380. `src/player/index.ts`, `playable.ts` and `src/explorer/` don't change, because the bootstrap has 33 bytes left.
- Mutations: the listener added by the plan's own mount; one listener for each reader; `leave` before the view has opened; an entry for a view that failed; the link found by its task alone, with two plans; a line that comes back old after a change of view; focus on the page after an edit; a second `popstate` listener.
- Out of scope: the words. Tags and a line above the plan.
- Done when: the listed tests pass, `tests/explorer.test.mjs` passes, and `node scripts/bundles.mjs` does.
- Review: Codex, on history with both kinds of jump, and on edits.

### Phase 5: Guides, apps and the landing page

Tag: mermaid-run-4-phase-5
Demo: on the landing page, below the shop, that shop's winter plan. Press "Move to a new card provider", land on the shop with Orders and Stripe tagged, open Stripe and read "Under way: Move to a new card provider" below it, and return to the task. Then choose the plan among Playground's examples, and open the same file in VS Code.
Depends on: phase 4

No scaffold: the three lanes share no file, no type and no function. Each can start as soon as lane 4c is merged. Before that Read and Playground have no "Planned" line, and the landing page's is an ordinary link, so cases 6 and 12 would stay red.

What phases 1 to 4 already did: DESIGN.md, the Gantt chapter of Language.md, the "Planned" words, the "Relay also draws" line of Apps.md and most of Architecture.md. Playground recognizes a bare `gantt`, draws it, copies it as a fence that draws, and puts the cursor on a bad date. Playground, Read and the VS Code preview follow a task and return. `npm run diagrams` says "26 tasks" with both sizes, and its phone picture has every section open. None of that needs code here.

What still leaves Gantt out:

| File | Where |
| --- | --- |
| README.md | The first sentence, the status paragraph ("It doesn't draw other diagram types yet", "Gantt first") and the row of RFC 032 |
| docs/author-guide.md | The first paragraph, a section after "Class diagrams", "Open a part" and "Limits and errors" |
| docs/large-systems.md | "Five types" twice, and that a plan can lead into the system |
| docs/install.md | The first sentence, `plain: true`, what `loadPlayers` loads, and three of the known limits |
| Product.md | The first paragraph, the P1 row, and "Gantt charts, then charts Mermaid draws" |
| Language.md | The refused types, which say "other than flowcharts, sequences, state diagrams, ER diagrams and class diagrams" |
| Apps.md | What Rename Symbol renames |
| Architecture.md | The row of `loadPlayers` |
| AGENTS.md, .claude/rules/diagrams.md | The first sentence, and the table of types by question |
| RFCs/032-mermaid.md, Plans/README.md, Plans/gantt.md | Their status |
| apps/web/examples.mjs, app.mjs, playground/ui.mjs | The examples, their names, and the words the editor colors |
| apps/vscode/README.md | The first paragraph, and F2 |
| apps/landing/src/sections/start/Start.astro, apps/landing/src/demo/players.ts | "A Mermaid flowchart or sequence diagram", and the comment on what needs code |

`Problem-statement.md`, `package.json` and `apps/vscode/package.json` list no types, and `Examples/plan.md` and `plan-long.md` are pinned by tests, so none of them changes.

#### The landing page, as tried

A prototype ran on the built page at 1440, 768 and 375 px in both themes, with motion, with reduced motion, by mouse, touch and keyboard, and without scripts. It isn't in the repository.

- The plan goes below the shop, in the same section, without a heading. Above it is one paragraph: "The shop’s winter plan leads to what it changes. Press “Move to a new card provider” to see Orders and Stripe marked above, then open Stripe to read what is planned for it." It says "winter plan" because the button there says "Return to Winter plan", and the title is nowhere else on the page.
- `plan.md` is joined to `shop.md` before Relay reads them, as one document with the ID `scale`. So the IDs are unique, and the shop knows its planned tasks. `shop.md` doesn't change, and neither does the hash in `tests/published.test.mjs`, which reads the file and not the page. On its own `plan.md` gives four `E_REFERENCE`, because the shop is in the other file.
- No "Planned" line is under the overview, because every part the plan changes has a drawing of its own. The overview stays 513 px high at 1440 px. Lines are under Orders, Stripe, Checkout, Mobile app and Background work. Payment client has none, because its only task is done.
- Mounting the plan made the page 175 px longer on a computer and 351 px on a phone. Relay adds the text version, 245 and 413 px, and takes back the 70 and 62 px that `diagram.css` keeps for a title bar, which a diagram with one view doesn't have. With both settled in `scale.css` the page's height doesn't change by a pixel.
- The text version repeats every row, so it's hidden from view as the shop's is. It has links, and a keyboard would walk through them unseen, so it shows while the focus is in it. Without scripts it shows always.
- Arriving puts the line at the top of the window and tags on Orders and Stripe, at every width. The line makes the shop 82 px taller, 142 on a phone. Returning puts the task back within a pixel, also after opening Stripe, which has another height.
- `pointing.ts` doesn't get in the way. An arrival clears its highlight, the focus goes to the line, which isn't a `.relay-enter`, and nothing is lit or faint afterwards.
- `scale.ts` does. The shop prints in only when it's seen. Someone who scrolls past quickly, or follows a link further down, and then presses a task gets tags floating over an empty sheet for a second. A press on a task has to end the print first, with `demo.stop()`.
- The dates put the tasks in eight weeks, 30 November to 24 January. Ten weeks turn the axis to months and make the bars small. Dates that haven't come yet made "done" and "under way" untrue, and there was no line for today.
- The plan's code is 7.1 KB gzip in two files, and is loaded with the shop's when the reader is within a screen of it.
- Of the page's 154 tests 6 failed, all because `shop()` in `e2e/support/examples.ts` finds two diagrams in the section. With `[data-scale-diagram]` they pass, and the last line of "Orders shows its story, tables and classes without scripts" then has to look for its words in the section, where the copy is.

Test cases, each in one file:

| | Case | File | Belongs to |
| --- | --- | --- | --- |
| 1 | The guide's plan leads to its system, and the system's drawing names the task | tests/gantt-guides.test.mjs | a |
| 2 | README, Product, the three guides and the extension's README each name Gantt charts among what Relay draws, and none says they are still to come | tests/gantt-guides.test.mjs | a |
| 3 | `npm run diagrams` on `Examples/plan-long.md` says "26 tasks" and both sizes, and with `--phone` the picture of the plan is at least as tall as the phone size it printed, 2,868 px, so no section is closed | tests/gantt-guides.test.mjs | a |
| 4 | A bare plan in Playground is drawn, and what it copies is one fence that draws in a strict build, with CRLF too | tests/apps-gantt.test.mjs | b |
| 5 | A wrong date in a bare plan puts Playground's cursor on that date | tests/apps-gantt.test.mjs | b |
| 6 | Playground's examples have a plan that draws cleanly. A task there leads to the shop and back, and the shop's line leads to the task | tests/apps-gantt.test.mjs | b |
| 7 | Read opens the same file on a phone, and a task leads to the shop and back | tests/apps-gantt.test.mjs | b |
| 8 | VS Code's Problems marks a wrong date at its own token | tests/vscode.test.mjs | b |
| 9 | Rename Symbol changes a task in its plan, and a part in the shop and in the plan. On a section it refuses with a sentence about tasks | tests/vscode.test.mjs | b |
| 10 | Two diagrams in one document come back in order. When the second doesn't fit, the build stops | apps/landing/src/diagrams/publish.test.ts | c |
| 11 | From a page that opens at the plan: a press on the task, by mouse and by touch, shows the shop complete, with tags on Orders and Stripe and the line at the top. The button returns to the task at the same height, with the focus on it | apps/landing/e2e/plan.spec.ts | c |
| 12 | Stripe names the task below its drawing, and a press there leads to the task | apps/landing/e2e/plan.spec.ts | c |
| 13 | By keyboard, Enter on a task arrives, and Enter on the button returns. Tab goes on to the plan in words, which shows only then | apps/landing/e2e/plan.spec.ts | c |
| 14 | The page is as long after the shop and the plan have mounted as before | apps/landing/e2e/plan.spec.ts | c |
| 15 | Without scripts the plan is there in words, and its link leads to the shop's drawing | apps/landing/e2e/access.spec.ts | c |
| 16 | The plan's code loads only near the shop and stays under 8 KiB gzip | apps/landing/e2e/fit.spec.ts | c |

Case 13 and 16 are `@desktop`. Cases 11, 12, 14 and 15 run on both, because touch and the narrow drawing change them.

Existing tests that get a line and no new case: the sizes in `fit.spec.ts` also measure `[data-scale-plan]`, and the limit in `tests/guides.test.mjs` goes from 2,000 to 2,350 words. Already covered, so don't repeat: every fence in the guides draws or gives the code it names (`docs.test.mjs`), the remark site and the VS Code preview both ways (`gantt-links`, `gantt-reader`), what a rename changes (`gantt-rename`), accessibility in both themes (`access.spec.ts` checks the whole page) and Return at every place (`gantt-return`).

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, README.md, Product.md, Apps.md, Architecture.md, Language.md, .claude/rules/diagrams.md, AGENTS.md, RFCs/032-mermaid.md, Plans/README.md, Plans/gantt.md, tests/guides.test.mjs, tests/gantt-guides-regressions.test.mjs | contracts, DESIGN.md, Examples/plan.md | tests/gantt-guides.test.mjs, tests/docs.test.mjs, tests/structure-guides.test.mjs | opus | merged | deliver/mermaid-run-4-5a | a reader with only the guide links a task |
| b | S | apps/web/, apps/vscode/src/, apps/vscode/README.md, tests/apps-gantt-regressions.test.mjs | contracts, Examples/plan.md, tests/apps-structure.test.mjs | tests/apps-gantt.test.mjs, tests/vscode.test.mjs, tests/playground.test.mjs, tests/read.test.mjs | codex | merged | deliver/mermaid-run-4-5b | the plan is in both apps, both ways |
| c | M | apps/landing/src/, apps/landing/README.md, apps/landing/e2e/scale.spec.ts | contracts, .claude/rules/landing.md, src/player/gantt-arrive.ts | apps/landing/src/diagrams/publish.test.ts, apps/landing/e2e/plan.spec.ts, apps/landing/e2e/access.spec.ts, apps/landing/e2e/fit.spec.ts, apps/landing/e2e/support/examples.ts | opus | merged | deliver/mermaid-run-4-5c | there and back at three widths, both themes |

Tests: Codex writes those of lanes a and c, Opus those of b.

For the test writers:

- `tests/apps-structure.test.mjs` shows how to open Playground and Read, and `tests/vscode.test.mjs` has a list of types for Problems and one for Rename Symbol. A row there is enough for cases 8 and 9, apart from the section.
- On a phone Playground hides the source behind a tab, so case 7 is Read's.
- For lane c, write the test against `[data-scale-plan]`, the plan's host, and `[data-scale-diagram]`, the shop's. The writer of c's tests also changes `shop()` and the one line in `access.spec.ts` said above, and those are green before and after the lane.
- Case 11 has to go straight to the plan and press at once, or the shop has printed already and the test proves nothing.
- The page scrolls smoothly, by its own CSS too. Wait until it's still before you press a key or measure. Without scripts, the link takes about two seconds to land.
- What day it is moves the line for today, and after January 2027 there is none. No test on the landing page may depend on it.

After this phase the coordinator runs `npm run candidate`, `npm run candidate:check` and, once, `npm run candidate:desktop`, because the packaging and the extension's bundle change. No public export is added. If one turns out to be needed, it gets a line in `tests/candidate/consumer.test.mjs`.

#### Lane 5a brief

- Goal: someone who has only the guide writes a plan that leads into their system, and no page still says Relay can't draw one.
- Interface: none.
- Behavior:
  - The author guide gets a section "Gantt charts" after "Class diagrams". It says when to use a plan, shows a plan and a small system in two fences with `%%@changes`, and says what a reader sees both ways: the task says what it changes, and the system says what is planned. A task needs an ID to be named. The first task needs a start.
  - Show a path that leads to a part, and one that leads into a part's own diagram. Say what a wrong path gives, `E_REFERENCE`, and what an end before its start gives, each with a fence in the form `docs.test.mjs` reads.
  - The first paragraph says what a plan is for in one sentence, as for the other types. "Limits and errors" gets one sentence: 60 tasks, 12 sections. Use fewer words than 2,350 if you can.
  - "Open a part" says a task can hold a diagram too, without another example. A section can't.
  - `large-systems.md` says "six types", and has a short part on a plan for a large system: where to put it, and to point at the deepest part that says enough.
  - `install.md` says that a plan needs `loadPlayers` for its links to go there and back, and that it never plays. Its limits get the plan's.
  - `.claude/rules/diagrams.md` gets the row "What happens when, and what does it change?", and tells an agent to suggest `%%@changes` when a document has a plan and a system.
  - Take the wording of the other rows in the table above. Where a page says what comes next, it's the charts Mermaid draws.
  - `Plans/gantt.md` gets a status that links here. The two people in its Success table are for the owner to ask, so say that this is still open.
- Entry points: the guide, which is also `AUTHOR-GUIDE.md` in the package; README; the guides' links from the landing page.
- Invalid inputs: none. It's prose.
- Decisions already made: the guide teaches `%%@changes` before tags such as `crit`, because that is what Relay adds. Dates in examples are fixed, and no sentence says "next month". rr and Foreman aren't in it.
- Mutations: a task without an ID in the example; a path to a part that isn't there; "five types" left somewhere; a page that says Gantt is next.
- Out of scope: `Examples/`, DESIGN.md, the Gantt chapter of Language.md, `evidence/`, the apps' own READMEs.
- Done when: the listed tests pass, and someone who hasn't seen the plan reads the new section and can say what each line does.
- Review: Codex, by reading. Follow the new section with a new file and nothing else, link two tasks to `Examples/shop.md`, and report every place you had to guess. Then read for a sentence that would fit any product.

#### Lane 5b brief

- Goal: the apps show a plan as one of the types, and not as an exception.
- Interface: none.
- Behavior:
  - `examples.mjs` imports `Examples/plan.md` as `plan`, after `class`. `titles` in `app.mjs` calls it "Gantt chart · What changes in the shop, and when", in the form of the three before it.
  - `highlight` in `ui.mjs` colors `gantt` and `section`. `section` only at the start of a line, because it's an ordinary word in prose and in names.
  - `apps/vscode/src/worker.mjs` refuses a cursor that isn't on an ID with "Put the cursor on the ID of a part", once for `part` and once for `rename`. In a plan both say: "Put the cursor on the ID of a task, such as move in Move :move, 5d." Every other diagram keeps its sentences.
  - The extension's README names the type, and says that F2 on a task's ID renames the task, and on a part's ID also what the plan says about it.
- Entry points: Playground's menu, which Read shares; a paste; F2.
- Invalid inputs: a cursor on `section Payments`, on `excludes weekends`, on a date and on a task without an ID.
- Decisions already made: Playground keeps putting `%%@relay 1` at the end of a pasted plan. Language.md lets it stand anywhere after the header, it draws there, and state, ER and class diagrams get it there too. So `markerEdit` in `source.mjs` doesn't change, which this plan said before.
- Mutations: the example missing from `titles`, so the menu doesn't have it; `section` colored in prose; the new sentence in a flowchart; CRLF lost in the copied fence.
- Out of scope: `scripts/author.mjs` and `src/`. Both are right already.
- Done when: the listed tests pass, and `npm run build:web` does.
- Review: Opus, by using both apps at 1280 and 375 px.

#### Lane 5c brief

- Goal: a visitor who isn't an engineer presses a task, sees what it touches, and is back without looking for the way.
- Interface: `publishAll(markdown, options): Promise<PublishedDiagram[]>` in `publish.ts`, every diagram of the document in its order. `publish` keeps its signature and gives the first. `mustFit` checks all of them.
- Behavior:
  - `plan.md` in `src/diagrams/` is the plan below. `Scale.astro` publishes `shop + "\n" + plan` once, with `id: "scale"`, 1020 px and `mustFit`. Below the shop come the paragraph said above, `max-w-copy mt-10 sm:text-lg`, and `<Diagram ownHeights data-scale-plan class="mt-6">`.
  - `mountWhenNear` mounts the plan right after the shop and `followPointing`, so a task never leads to a shop that isn't mounted. When the shop stays static, the plan does too, and its links are ordinary ones.
  - A click on `a[data-task]` in the plan calls `demo.stop()` first, in the capture phase, because Relay's own listener on the figure would open the shop before.
  - `scale.css`: `.js [data-scale-plan] figcaption:not(:focus-within)` is `sr-only`, and the plan's root keeps no room above it before it's mounted. That rule in `diagram.css` stays as it is for the others, which all have a title bar.
  - `Start.astro` says "Paste a Mermaid flowchart, sequence diagram or Gantt chart into the playground". The comment in `players.ts` and the README say what a plan needs its code for.
  - The README says that `plan.md` is read together with `shop.md`, how to check the two in one go, and that its dates are set again before a release.

```
gantt
  title Winter plan
  dateFormat YYYY-MM-DD
  excludes weekends
  %%@relay 1
  %%@view plan
  %%@changes retries shop.orders.payclient
  %%@changes provider shop.orders shop.stripe
  %%@changes checkout shop.web.checkout
  %%@changes parcels shop.mobile shop.background

  section Payments
  Retry failed charges :done, retries, 2026-11-30, 5d
  Move to a new card provider :active, crit, provider, 2026-12-07, 15d
  Switch the old one off :milestone, off, after provider, 0d
  section Shopping
  Pay without an account :checkout, 2027-01-04, 5d
  Follow a parcel :parcels, 2027-01-11, 10d
```

- Entry points: the page, a link to `/#scale-title`, a visitor who presses a task before the shop has printed, the browser's Back.
- Invalid inputs: a plan's code that doesn't arrive, so the links are ordinary; a shop that Relay refuses; reduced motion; no scripts.
- Decisions already made: one paragraph and no heading. Five tasks, because the plan is the second diagram in its section. The copy sends visitors to Stripe, which plays what happens when a customer pays and now also says what is planned. No line under the overview.
- Mutations: the plan mounted before the shop; `demo.stop()` left out; the plan in words always hidden, so a keyboard gets lost; the 70 px kept; the plan published on its own, so its links lead nowhere; a second `id`.
- Out of scope: `shop.md`, `pointing.ts`, the print of the shop, a story on the plan, other sections.
- Done when: the listed tests pass, `npm --prefix apps/landing run verify` does, and the pictures at 1440, 768 and 375 px in both themes were looked at: the section, an arrival, Stripe and a return.
- Review: Codex, on the page itself by mouse, touch and keyboard. Read the paragraph as someone who doesn't know what a Gantt chart is.

## Where the source plans are wrong about the code

- "Dates come from Mermaid … Relay takes the times": the scheduler can only be reached through the whole plugin, which puts `validate` at 284,080 bytes against a limit of 256,000. `validateDocument` can't wait for a file to load. Relay adds up the dates itself, and Mermaid's are the test. The dates are the same.
- "When the date format has no time of day, round to the nearest day" was for the hour a clock change adds. In UTC there is none. The rounding stays, for lengths in hours.
- `x` "shown in UTC" holds. `X` can't be taken from Mermaid at all: it reads a start in seconds as milliseconds.
- "`after nope`, or a format with no year, starts at the current day": also formats with only times. All three are fixed, so no page depends on the day it's built.
- "The explorer's check that every link is drawn skips this type": it doesn't have to. The index has no links for a plan, and the check has nothing to compare. That saves code in the bootstrap.
- "Today, an ID inside `shop.payments` that matches one of its neighbors is that neighbor": run 3's `shareParts` already stops that between types. A plan in a plan still needs the rule.
- "Print opens every section": print shows the wide drawing, which has every task. There's nothing to open.
- "The published format stops at 24 parts and 6 groups until flowcharts phase 4": that phase is done. The limits are 60 and 16 for a drawing without a story.
- "A `<details>` for each section, with its own drawing": the player, the explorer and the camera ask for `svg` elements directly in the map. They now ask for elements with an ID. The zoom needs one drawing, so on a phone a long plan fades instead.
- "The main script has no room left": 214 bytes, and the plan needs 89 of them, if the page's file shares nothing with the bootstrap.
- "Tests: a tag never covers a part's name or an arrowhead, in all six types": five. No path can name a task as something a plan changes.
- "`%%@legend` as in a flowchart": it names a color, and Mermaid's Gantt syntax has no way to give a task one. The team's palette applies as everywhere.

## Decisions on the questions this plan raised

The first nine change what a reader sees or hears.

1. A bar says what its tag will say. For a part deep inside another, next to one that isn't, the row names the two outer parts, and the text version says where inside.
2. Deeper parts keep their tags. After arriving at Shop, opening Payments shows the tag on Retries.
3. The dates along the top are Relay's. An author's `axisFormat` was chosen for one width, and there are two.
4. The chart runs over whole weeks or months, so the first and last date have an edge to stand on.
5. In plans over several years only dates outside the first year say theirs.
6. "Planned" leaves out what's done, and says "Under way" for what has started. Neither depends on today.
7. A part with no diagram of its own is still told, in the view that draws it.
8. Three planned tasks at most below a drawing, so a busy part doesn't push its caption off the screen.
9. A plan without a title says "Return to the plan".
10. A task leads to one system. Two would need two buttons back and two sets of tags.
11. `done` and `active` together is under way, as Mermaid draws it.
12. An end before its start is an error, though Mermaid draws it backwards.
13. A duplicate ID is an error. In Mermaid the last one wins, and `%%@changes` would be a guess.
14. A section can't hold a diagram. It has no ID in Mermaid, and its name can be there twice.
15. `%%@changes` and `click` on one task is an error, for the same reason as with a diagram inside.
16. A task without an ID is named by its words in quotes, only so the error can show the finished line.
17. History entries keep the address. A `#` for each task would break sites that use it, and nobody asked for links to a task.
18. Links are attached to a finished drawing by writing it again. Editing the HTML afterwards would need a parser where there's none.
19. `ties` are words and view paths, not figure IDs, so an edit that changes neither rebuilds nothing.
20. The first and last day are the same at both widths, chosen for the phone.
21. A plan without any title is called "Plan" where a name is needed.

22. A view lists a planned task once, and joins the names of the parts there that have no diagram.
23. The text version adds only the planned tasks the line leaves out. A screen reader would hear the others twice.
24. "4 more in Checkout rebuild" goes to the first of the four, because the reader has just read the ones before it.

No question is left for the owner.

## Log

- 23 December: phase 5 and the run are done. All five gates pass at fff6f0d: 7,361 library tests, 167 landing page tests, and the release candidate built, checked and installed in VS Code. Merged to local `main`, not pushed.
- 23 December: the fixes were reviewed by the agent that didn't write them. `layout()` no longer takes whole-day plans in the year 0000, which only a direct call can ask for. `explorer/address.ts` first remembered the view a reader left, to restore it on Back. That memory went stale with a page's own routes, a rebuilt explorer and Forward, so it now only opens what the address names.
- 23 December: three final reviews of the whole run, 20 findings. The guides now say what a written end date means, how to place a key date, which path a dashed part needs, and that a plan shares no parts. The author guide's limit went from 2,350 to 2,400 words for that. One old test still expected two plans with one name, and it's gone. In the code: lines that crossed headings and names, layout input the scheduler would refuse, a format without a date, a format so long that it froze the compiler (now 100 characters at most), a rename that blamed the wrong diagram, and a path written through a group. On the page: a plain link to a view inside another, which the explorer now opens with `explorer/address.ts`, a plan that started scrolled to the right on a phone, a tag that took no click at its center, and the landing page's plan staying off when a phone reloads far below the shop.
- 23 December: Opus reviewed the way back. Five findings, all held and fixed: a page that ends soon after the system, a router that shows a loading page first, a Return that stopped working when the article went while it was going back, four rules for when Relay stops placing the reader that had no test, and one rule about figure IDs that was written twice.
- 23 December: lane 5c landed. The plan mounts after the shop and not inside `mountWhenNear`, which would have left the shop blank until the plan's code arrived. A 320 px screen, which the plan didn't check, needed a rule of its own.
- 23 December: phase 4 is tagged at fd5b2f8, with both gates passing. Lane 5a, the guides, landed after it.
- 23 December: Codex reviewed phase 4's planned lines and following them. Eight findings. Three were two plans with one name, which sent a reader back to the wrong one, so a plan that says what it changes now needs a name of its own (`E_CONFLICT`). Fixed too: Back leaves the open view alone when the link is gone, an edit doesn't pause a playing story, a plan that can't be read leaves its links to the browser, and each part's name is isolated for right to left text. The last is a follow-up.
- 23 December: fixed Back and Return after a router restores a visit or replaces the article. The page keeps its own scrolling, and two presses of Return together go back once. In Chromium and WebKit the row came back to 130 px with React Router’s 30 ms loader and Astro’s ClientRouter.
- 23 December: phase 4's lanes landed, with the fixes for the review of phase 3's arriving and tags. All eight findings held: a closed section at a map's greatest height, a copy of the plan in another article, a swatch that is only in the legend, an article mounted again at once, names without a space, a task of another plan with a tag, a plan without its explorer, and a missing doc comment. Fixed beside them: the explorer's buttons after a section closes, a second text version in the second print, a plan's own task taking the click on what is planned for that plan, and Read dropping the state of a history entry. The review of returning found that routers and a page's own anchors restore the wrong scroll after a jump.
- 23 December: phase 5 prepared, without a scaffold, because its lanes share nothing. The landing page's plan was tried on the built page as a prototype, and Playground and Read with `Examples/plan.md`. Found and changed above:
  - Playground, Read, VS Code and `npm run diagrams` already do nearly everything this phase asked of lane b. It's a small lane now, and `scripts/author.mjs` and `markerEdit` don't change.
  - The plan made the landing page jump when it mounted, by its text version and by room for a title bar it doesn't have.
  - Pressing a task before the shop had printed left tags on an empty sheet.
  - Six browser tests looked for one diagram in the section and found two.
  - `Problem-statement.md` and the examples need no change. Architecture.md needs one line.
- 23 December: phase 3 landed at `ab6138a`. `npm run verify` had 7,191 passes of 7,218 with 27 skipped, and the landing page's gate 151 with 3 skipped. A plan's page script is 6,083 bytes, the bootstrap 35,808. Added while building: `history.scrollRestoration`, a router's copy of our state, and a page that scrolls inside an element, all under "History". Its reviews run while phase 4 is built.
- 23 December: phase 4's scaffold. Bootstrap 35,807, explorer 35,101, `validate` 257,490, and 5,024 for a plan. All of the phase was written once as a prototype and tried in Chromium with a prototype of lane 3b: there, Back and Forward at both widths, a plan inside its shop that nobody had opened, print, destroying the article, and edits in Read. It isn't in the repository, apart from the wiring and the look. Found against the code and changed above:
  - With planned tasks in `ties`, every new date built the shop again. That ended an open visit and paused a story, and merged tests of phase 3 forbid both. The reader now changes only the words. `matches.ts` doesn't change.
  - Swapping the line itself didn't last. A player puts back the elements it started with when its view closes, so the element has to be there from the start.
  - A plan's code ran only for a plan that is shown. The link under the shop did nothing when the plan was inside the shop and closed. The code now gets `sessions` when it's loaded and not with each figure. That takes 3 bytes off the bootstrap before gzip.
  - `relink` finds the new links without a change, and a stale preview never has the line, because it's a clone of the map alone. `copyPlace` does need a change for a focused link.
  - "In the text version" and "not heard twice" contradicted each other. The line counts as text, and the caption has the rest.
  - "And 4 more in Checkout rebuild" needs the plan's title, which `Planned` didn't have. A task can also change two parts of one view.
  - Two lists of jumps can't share one history, so `leave` takes both kinds.
  - `prepare.ts`, `root.ts`, `figure.ts`, `description.ts` and `gantt.ts` need nothing more from the lanes.
- 23 December: phase 3's scaffold. Bootstrap 35,806, explorer 35,101, `validate` 257,490, and 2,174 for a plan. All of the phase was written once as a prototype and tried in Chromium on both examples: arriving, two jumps, Forward, a router's entries, a closed section, a plan inside its shop, a missing target, and a light and a dark page. It weighed 4,946 bytes and isn't in the repository, apart from the shared files. Found against the code and changed above:
  - The link over a row can't be a `.relay-enter`, which takes the pointer and colors the row. It's a `.relay-row` that lets the pointer through. No mouse can focus it, so plain `:focus` shows the ring after a return, and `focusVisible` isn't needed.
  - "The outermost view that isn't already an ancestor" sent the shop's Back to Orders when that was open. The way starts at the closest view around both.
  - The line goes in before the view opens, and comes off if it fails.
  - A visit names its plan by path. In Read an edit replaces both the plan and the `<article>`.
  - The `popstate` listener can't go with the last plan that is shown. A plan inside the shop is hidden during a visit.
  - An arrival marks any entry that has none of ours, and not only the first.
  - Today's empty groups didn't say where they are. They have `data-y`, `data-top` and `data-bottom` now.
  - Read mounts a diagram before it's in the page, keeps early copies without links, and loses open sections when it builds a plan again.
  - `place` takes one object for what is around the part. Six arguments, four of them lists of the same type, were easy to swap.
  - A link in the text version arrives too, and the return goes back to it.
  - `shop.payments.retries` alone arrives in Payments, which is lane a's test. The tag on Payments one level up is lane c's.
- 23 December: phase 2 is merged and reviewed, each half by the provider that didn't write it. Fixed: a rename blocked by an error that was already in another plan, a rename that missed a command without its task, a repair that moved dates, slow comparing of very long names, two copies of the rule for close names, a task that led to its own plan, a deeper part's new name that `ties` missed, arrows an author wrote that a phone dropped, prepared data whose words, parts and paths disagree, the last 3 px of a bar that weren't in its link, and problems out of source order in a strict build. Also, dates along the top now stand at least 8 px apart. Rejected: `tiesText` can't return a failed `Result`, because it only writes strings and booleans, and that can't throw.
- 23 December: phase 1 is merged and reviewed by Codex and Opus, each on the other's lanes. Fixed: a plan with times that got no date along the top on a phone, days off without times in a plan with times, tasks of no length, a marker at midnight in the payload's check, long subtitles, marker lines through names, the opener over dates, wide section names, 59 names to wait for, and types such as `__proto__`. Renaming a task by a flowchart's rules goes to lane 2c. Rejected: an excluded moment such as `202701051200` moves tasks in Mermaid only when they reach that exact minute. Relay takes off whole days and warns about the word.
- 23 December: phase 2's scaffold. Bootstrap 35,806, explorer 35,100, `validate` 254,923 and its limit raised to 260 KiB. Three tests wait for lanes. Found against the code and changed above:
  - `drawing()` can't take the addresses, because it's in the bootstrap. The table of types carries them.
  - `tiesBetween` gets figure IDs by root, because two diagrams with one name are allowed until a task points at one.
  - The row's `<a>` doesn't hold the strip and the bar. Its face lies over them.
  - The page's script for a plan is written by `figure()`, so it's lane d's and not lane b's.
  - A site that splits a document before Relay reads it can't have "words without a link": the name is unknown, which is an error by the table. One that splits the finished page keeps a link to nothing. gantt.md wants that task to look like plain words, so `gantt-rows.ts` in phase 3 should take the link off when its target isn't on the page.
  - "Did you mean shop.payments or shop.orders?" broke the rule that a close name is within half the letters. The table now has a row for each case.
  - New rows: no path, a `click` on the same task, a diagram with an error of its own, and `%%@changes` in another type.
  - The text version keeps phase 1's "Changes Payments", without "It".
- 23 December: phase 1's scaffold is f1f3320. Bootstrap 35,790 of 35,840, explorer 35,084, validate 241,211. 46 tests wait for lanes. Three choices after reading it: a name may use the room its own dates leave, `Plan.off` covers the weeks around the tasks because the mock shades the weekend after the last one, and `toggle` needs no listener because the map's size changes.
- 23 December: Codex critiqued the plan against the code. Ten findings, all held, all applied: routes that aren't drawn, `<details>` in the explorer, what `ties` compares, links after a rebuild, a second writing that fails, `open()` that hides a failure, two jumps in the history, links in the tab order, `%%@view plan` without a title, and one pair of ends for both widths.
- 23 December: written on `plan/mermaid-run-4` from the approved plan and mocks, against e48d8a4. The package was installed in that worktree only, and no manifest changed. Tried there with scripts: the package's sizes in each bundle, the date cases in three time zones, Relay's arithmetic against Mermaid's on its own cases and 60,000 random charts, the bootstrap with everything it will hold, the tags on every part in the documents, and history with focus and scroll on a small page. All prototypes were removed. Not tried: a drawing of a plan, `<details>` in a Relay figure, `relink` in the reader, tags on groups, and any phone or screen reader. No product code changed, and the repository's gate wasn't run.

## Follow-ups

- While a page prints, an edit in Read that moves tasks between the line and the text version changes the line in that print and leaves its text version as it was. The screen and the next print are right.
