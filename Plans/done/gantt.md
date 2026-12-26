# Plan: Gantt charts that open the system they change

**Status:** done, 23 December 2026, in the lanes of [mermaid-gantt.md](mermaid-gantt.md), which has the order, the tests and the log. Still open: Riley has to ask the two people in the [Success](#success) table. Decisions are in [RFC 032](../../RFCs/032-mermaid.md). Needs [the foundation, shared pieces and larger limits](mermaid-flowcharts.md), [color roles](theming.md#phase-1-color-roles-and-host-colors) and [sequence phase 2](sequence.md#phases), which lets any diagram type sit inside another.

## TL;DR

Relay draws Mermaid's Gantt charts in its own style, readable on a phone. An author can say which parts of a system a task changes. Clicking the task goes to the system diagram with those parts tagged, and one button returns to the same task. It's for people who have to follow a plan without knowing the system behind it.

## Problem

**Who.** A product manager, a founder or a new engineer reading a project plan that someone technical wrote.

**What.** They struggle to tell what a line like "Move to the new card provider" touches, because the plan has the dates and the system diagram is in another document or in someone's head. They ask in a meeting, or they nod and find out late that checkout goes down that week.

**Evidence.** Thin. Riley asked for this, and we've seen no outside users. A quick look at other tools found ClickUp letting people [attach diagrams to tasks](https://clickup.com/p/gantt-chart-software/data-architect), and Sparx Enterprise Architect putting [a roadmap on top of an architecture diagram](https://sparxsystems.com/enterprise_architect_user_guide/17.1/tech_ea_roadmaps.html). Neither shows a plan item leading to the part it changes. We didn't check every tool.

**Why now.** Relay already has named parts with stable paths, such as `shop.payments`, and a plan and a system can be in the same Markdown file. The missing piece is one line that connects them.

## Jobs to be done

When I'm reading a plan, I want to see what a task touches, so I can judge the risk without asking an engineer.

When I'm writing a plan, I want to point a task at a diagram I already have, so I don't have to explain the system again in every line.

It should feel obvious (a task that leads somewhere looks like it) and safe (there's always one clear way back).

## What it looks like

````markdown
```mermaid
gantt
  title Checkout rebuild
  dateFormat YYYY-MM-DD
  excludes weekends
  %%@relay 1
  %%@view plan
  %%@changes provider shop.payments shop.bank
  %%@changes retries shop.payments

  section Payments
  Retry failed charges          :done, retries, 2027-01-04, 5d
  Move to the new card provider :active, crit, provider, after retries, 10d
  Cut over                      :milestone, cut, after provider, 0d
```
````

Any Mermaid viewer draws it as a normal Gantt chart. The `shop` diagram is somewhere else in the same document, before or after, with any amount of text between.

### The reader

1. They see the plan: three lines, two finished or under way, one date everything leads to.
2. Under "Move to the new card provider" it says "Changes Payments and Card provider →" in blue, so they know what it touches before they click. They click anywhere on the task, or tap it, or press Enter.
3. The page goes to the shop diagram. Payments and Card provider carry a small "Changes" tag. A line above the drawing says "Move to the new card provider changes Payments and Card provider, 11 to 22 January", with a button, "Return to Checkout rebuild".
4. They can open Payments from there to see more, since it's the ordinary diagram. The line stays.
5. The button, or the browser's Back, puts them on the same task, with keyboard focus on it.

### The author

| Command | What it does |
| --- | --- |
| `%%@changes task path path…` | The parts this task changes, up to six. `shop.payments` is a part or a group, even if a diagram is inside it. `shop` alone goes to that diagram and tags nothing |
| `%%@view plan.provider` on another fence | A diagram inside the task, as in any other type. For detail that belongs only to this task |
| `%%@summary`, `%%@subtitle`, `%%@legend` | As in a flowchart. A subtitle is a good place for who owns the task |

A task can have one or the other. With both, a click would have two places to go, so it's an error.

If the parts are in different views, the page opens the closest one that holds them all, and tags the part each one is inside. `shop.payments.retries` and `shop.orders` open `shop`, with Payments and Orders tagged.

| Mistake | What the author sees |
| --- | --- |
| No part with that path | An error on the path, with the closest names |
| A path to a part borrowed from another view | An error that names the original |
| No `%%@view` on the plan or on the target | An error that shows the line to add. Without it a diagram has no path to go to |
| The task has no ID | An error that shows the whole line rewritten. An ID only works with a start after it, so `:24d` becomes `:build, after retries, 24d` |
| Two separate `shop` diagrams in the document | An error that asks for a different name on one, because the link would be a guess |

## How it looks

[DESIGN.md](../../DESIGN.md#gantt-charts) has the rules and links every mock. What the mocks decided:

- **Wide:** names and dates on the left, bars on the right, dates along the top. Sections are Relay groups with a full outline.
- **Phone:** each task gets a full-width line with its name and dates, and its bar below at full width. Names never have to fit inside a bar.
- **Bars:** done is filled quietly with a check, under way is action blue out of register, and the rest are outlined. A milestone is a diamond, and the legend calls it "key date". The legend lists the ones in use.
- **`crit`** gets a heavier outline and "critical" in the legend. Mermaid's bright red says something is broken, and nothing is.
- **What waits for what:** a line for every `after` would cover the chart. On a phone a task that hasn't started says "after Show delivery dates", because its strip is too far from the others to compare. Once a task has started, that no longer matters and "under way" or "done" takes its place. The wide chart leaves it to the text version.
- **The "Changes" tag** on arrival has its own shape, in ink. It needs room: over a part's top right corner by default, above the part for a small sequence participant, and never over a name or an arrow. A blue outline already means hover, the current step and the current state.
- **Vertical markers** are a labeled line across the chart. **Weekends and other excluded days** are a pale ground, if a day is at least 4 px wide.
- **A long plan on a phone:** past 12 tasks, only sections with a task under way start open. The others are one line and one bar, and open in place. The mock's 26 tasks would otherwise be about five phone screens of plan.
- **Colors** from an author or team work as in [other diagrams](theming.md).

### Sections that open on a phone

Use a native `<details>` for each section, with its own drawing, so it works without scripts and from the keyboard. Four things follow:

- A phone plan is several drawings, and the explorer expects one for each width.
- Returning to a task opens its section first, then focuses the task.
- Print opens every section.
- The sections that start open are chosen from `active` in the source when the page is built, and never from today's date.

### Today

A published page can be read months after it was built, so a "today" line drawn at build time would be wrong. The page's script adds it when someone opens the page. It needs the chart's first and last day and the left and right edge of the strips in the published data. The row for its name is always reserved, so nothing moves when it appears. A day outside the plan gets no line. If its name would touch an author's marker, the marker's name moves to a second row, which is also reserved. Without scripts, in print and in exports there's no line. `todayMarker off` turns it off.

## How it works

**Dates come from Mermaid.** Its scheduler handles `after`, `until`, excluded days and 20 date formats. We ran the example above through the plugin's public `layout` function and got the right dates, weekends skipped. Relay takes the times and does its own drawing. Four things need care:

| Case | What Relay does |
| --- | --- |
| A task that ends on a Friday has an `end` on Monday, and a separate `renderEnd` at the start of Saturday | Draw to `renderEnd` if there is one. That moment isn't part of the task, so the text says the day before: "11 to 22 January" |
| Mermaid adds up in local time, so `48h` over a clock change ends at 1 in the morning | When the date format has no time of day, round to the nearest day, and publish dates and not timestamps |
| A date that doesn't match `dateFormat` is guessed. `2027-03-20` under `DD-MM-YYYY` came out a day early in Chicago | Refuse it, with an error at the date that shows the expected format |
| `after nope`, or a format with no year, starts at the current day, so the same file publishes differently tomorrow | An unknown task is an error. A format with no year gets a fixed one and a warning. Formats with only times are fine |

A first task with no start is already an error in Mermaid. Formats that hold an exact moment (`x`, `X`, `Z`) are shown in UTC.

**It fits the `View`.** Tasks are parts, sections are groups and `after` is a link that isn't drawn. So opening, paths and the index work, and Mermaid gives exact ranges for task IDs, which rename needs. Three rules are different from a flowchart:

- The explorer's check that every link is drawn skips this type.
- A task never becomes a neighbor. Today, an ID inside `shop.payments` that matches one of its neighbors is that neighbor, so a task called `bank` would turn into the Bank part.
- A section with no tasks is left out, because a group can't be empty.

### Going to another diagram

This is most of the work. The explorer, the reader, rename and publishing each treat a set of connected diagrams as complete in itself, and here two sets depend on each other.

| Where | What changes |
| --- | --- |
| Compile | Paths in `%%@changes` are checked after every diagram in the document has compiled |
| Publish | Drawings can still fail after that, so the links are attached once all of them are laid out. If a target failed, the task is plain text with a warning. When diagrams appear one by one, tasks aren't clickable until the last one is there |
| Editing | The reader keeps a diagram that didn't change, and figure IDs contain a hash of the whole document. So a plan counts as unchanged only if what it points to is unchanged too, and links are rewritten when either side is replaced |
| Rename | It works within one set today. It has to collect `%%@changes` from the whole document, check every set it touches, and work when started from the plan |
| Without scripts | The task is a link to the shop's figure, and the browser's Back returns |
| Same set | A plan can be inside a part of the system it changes. Then it's a normal move in the explorer, with the same tags and the same line |
| Missing target | If a site splits the document and the shop isn't on the page, the task doesn't look clickable. The text version still names the parts |

If phase 2 runs long, parts in different views and the message for two `shop` diagrams can come after the rest.

### Arriving and returning

- **Arriving** pauses a story, turns on "Show full map" on a phone, and scrolls the line above the drawing to the top of the screen, with focus on it. Otherwise the phone's crop could hide the parts the reader came to see. On a phone with a story, the controls sit between the line and the map, so a tagged part can be below the screen. The part names in the line are buttons that scroll to it.
- **The tags** sit over the drawing, like the buttons that open parts, so playing a story doesn't erase them. If a step crops one out, the line above still names it.
- **The story** keeps its step. One that never started still says "Preview" and "Play from start". One that was playing says "Paused" and "Continue".
- **"← Back"** in the explorer stays inside the shop. Arriving doesn't add to its trail. The button in the line is the way to the plan, and it says where it goes.
- **The browser's Back** returns too, because that's what people press after a page jumps. The explorer doesn't touch browser history today, so this is the first time it does, with one entry for each jump. VS Code has no Back, so there it's only the button.
- **There's no zoom,** because the two drawings aren't one inside the other. The scroll is instant with reduced motion on.
- **After an edit** in VS Code, which rebuilds the preview, the tags and the line are cleared.

**The page script** for all of this, plus the today line, is its own file, loaded only when a page has a Gantt chart. The main script has no room left once [the other types land](mermaid-flowcharts.md#room-in-the-player). Gantt charts don't play steps.

## Scope

| | |
| --- | --- |
| **Must** | Draw all 11 documentation examples, wide and on a phone. `%%@changes`, there and back. Text version. Author errors |
| **Should** | The way back: a part shows the tasks that change it. Phase 3 |
| **Won't, for now** | Editing by dragging bars. Links to diagrams in other files. Working out which tasks are late: the file doesn't say when work really finished. Playing a plan through time, with the system changing along the way. That last one could be the best part, and it needs the rest to exist first |

## Phases

| Phase | Someone can | Done when |
| --- | --- | --- |
| 0. Mock | See it | Done, 23 December 2026 |
| 1. Chart | Read any Gantt chart in Relay's style | All 11 examples and the 121 valid test cases draw, or name a limit. Someone has looked at each example |
| 2. Links | Click a task and land on what it changes | The example above works both ways, by mouse, touch and keyboard, on a published page, in Read, VS Code and Playground. The landing page or a guide shows it |
| 3. The way back | Open Payments and see "Planned: Move to the new card provider, 11 to 22 January" below the drawing | It's in the text version too, and a system with no plan looks the same as before |

**Limits:** 60 tasks, 12 sections, 6 parts for each task. The published format stops at 24 parts and 6 groups until [flowcharts phase 4](mermaid-flowcharts.md#phase-4-embedded-diagrams-and-larger-graphs).

## Success

| What we want | How we'll know |
| --- | --- |
| A reader who isn't an engineer can say what a task touches | Riley and one person who isn't an engineer each get the example and are asked "What does moving to the new card provider change?" They answer from the page in under a minute |
| Nobody gets lost | The same people get back to the plan without help |
| Authors can write it | An agent with only the guide links five tasks to an existing system with no errors on the second try |

## Assumptions

| We believe | Confidence | How to check |
| --- | --- | --- |
| Plans and system diagrams live in the same document often enough | Low | Ask people in the pilot. If they don't, links across files move up |
| Going to the map with parts tagged is better than going straight inside the part | High | We drew [the map](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-arrive.html) and [the inside](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-arrive-inside.html). Inside Payments, Payments itself has nowhere to carry a tag, so the reader sees one of the two changes. The map shows both and what surrounds them |
| Authors will add the line | Medium | The agent guide can suggest it when a document has both |

## Tests

- Clicking a task opens the right view with only its parts tagged, and returning, by the button or the browser, puts focus on that task and restores the scroll position. Opening Payments in between doesn't change that.
- The link works with scripts off.
- Parts in two different views open the one that holds both.
- Editing only the plan, or only the shop, leaves working links. Deleting Payments makes the plan report an error.
- On a phone, arriving at a tall story in the middle of a step shows the full map, and each name in the line scrolls to its tagged part.
- On a phone, returning to a task in a closed section opens the section and focuses the task.
- A tag never covers a part's name or an arrowhead, in all six types.
- Renaming Payments updates `%%@changes` in the plan.
- The example's text says "11 to 22 January".
- A plan with `48h` over a clock change, one with `x` dates and the example publish the same dates from Tokyo and Chicago.
- A date in the wrong format is an error and is never guessed.
- At 328 px, a one-day task in a year-long plan can still be seen and tapped.
- A page opened next month shows today's line in the right place.
