# Plan: Gantt charts that open the system they change

**Status:** proposed, 22 December 2026. Not started. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Needs [the foundation and shared pieces](mermaid-flowcharts.md), [color roles](theming.md#phase-1-color-roles-and-host-colors) and [sequence phase 2](sequence.md#phases), which lets any diagram type sit inside another.

## TL;DR

Relay draws Mermaid's Gantt charts in its own style, readable on a phone. An author can say which parts of a system a task changes. Clicking the task goes to the system diagram with those parts marked, and Back returns to the same task. It's for people who have to follow a plan without knowing the system behind it.

## Problem

**Who.** A product manager, a founder or a new engineer reading a project plan that someone technical wrote.

**What.** They struggle to tell what a line like "Move to the new card provider" touches, because the plan has the dates and the system diagram is in another document or in someone's head. They ask in a meeting, or they nod and find out late that checkout goes down that week.

**Evidence.** Thin. Riley asked for this, and we've seen no outside users. A quick look at other tools found ClickUp letting people [attach diagrams to tasks](https://clickup.com/p/gantt-chart-software/data-architect), and Sparx Enterprise Architect putting [a roadmap on top of an architecture diagram](https://sparxsystems.com/enterprise_architect_user_guide/17.1/tech_ea_roadmaps.html). Neither shows a plan item leading to the part it changes. We didn't check every tool.

**Why now.** Relay already has named parts with stable paths, such as `shop.payments`, and a plan and a system can be in the same Markdown file. The missing piece is one line that connects them.

## Jobs to be done

When I'm reading a plan, I want to see what a task touches, so I can judge the risk without asking an engineer.

When I'm writing a plan, I want to point a task at a diagram I already have, so I don't have to explain the system again in every line.

It should feel obvious (a task that leads somewhere looks like it) and safe (Back always returns to where you were).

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
2. "Move to the new card provider" has the same mark as any part that opens. They click it, or tap it, or press Enter.
3. The page goes to the shop diagram. Payments and Bank have a blue outline. A line above the drawing says "Move to the new card provider · 11 to 22 January · Back to the plan".
4. They can open Payments from there to see more, since it's the ordinary diagram.
5. Back puts them on the same task, with keyboard focus on it.

### The author

| Command | What it does |
| --- | --- |
| `%%@changes task path path…` | The parts this task changes, up to six. A path names a part or a whole view, as in `%%@same` |
| `%%@view plan.provider` on another fence | A diagram inside the task, as in any other type. For detail that belongs only to this task |
| `%%@summary`, `%%@subtitle`, `%%@legend` | As in a flowchart. A subtitle is a good place for who owns the task |

A task can have one or the other. With both, a click would have two places to go, so it's an error.

If the parts are in different views, the page opens the closest one that holds them all, and marks the part each one is inside. `shop.payments.retries` and `shop.orders` open `shop`, with Payments and Orders marked.

| Mistake | What the author sees |
| --- | --- |
| No part with that path | An error on the path, with the closest names |
| The task has no ID | An error that shows the line with an ID added |
| Two separate `shop` diagrams in the document | An error that asks for a different name on one, because the link would be a guess |

## How it looks

**One mock first, for Riley:** the plan above with ten tasks, wide and at phone width, and the shop as it looks on arrival. After a yes, dark and a long plan.

- **Wide:** names on the left, bars on the right, dates along the top. Sections are Relay groups with a full outline.
- **Phone:** each task gets a full-width line with its name and dates, and its bar below at full width. Names never have to fit inside a bar.
- **Bars** use Relay's offset print. Done is filled quietly with a check, under way is action blue, and the rest are outlined. A milestone is a diamond. The legend lists the ones in use.
- **`crit`** gets a heavier outline and "critical" in the legend. Mermaid's bright red says something is broken, and nothing is.
- **What waits for what:** a line for every `after` would cover the chart. Pointing at a task, or moving focus to it, marks the ones before and after it. The text version says "after Retry failed charges".
- **Vertical markers** are a labeled line across the chart. **Weekends and other excluded days** are a pale ground, if a day is at least 4 px wide.
- **Colors** from an author or team work as in [other diagrams](theming.md).

### Today

A published page can be read months after it was built, so a "today" line drawn at build time would be wrong. The page's script adds it when someone opens the page. Without scripts, in print and in exports there's no line. `todayMarker off` turns it off.

## How it works

**Dates come from Mermaid.** Its scheduler handles `after`, `until`, excluded days and 20 date formats. We ran the example above through the plugin's public `layout` function and got the right dates, weekends skipped. Relay takes the start and end of each task and does its own drawing.

Mermaid uses the current day when a plan leaves out a start date, so the same file would publish differently tomorrow. Relay gives it a fixed day, and warns that the plan needs a start date if the result depends on it. Plans that only use times of day are fine.

**It fits the `View`.** Tasks are parts, sections are groups and `after` is a link that isn't drawn. So opening, paths, rename and the index work. Two things don't come free: Mermaid gives one range for a task's whole data, so rename has to find the ID inside it, and the explorer's check that every link is drawn has to skip this type.

**Going to another diagram is new.** The explorer moves within one set of connected diagrams, and here the plan and the shop are separate sets, with text between them. So:

- `%%@changes` is resolved after every diagram in the document has compiled. The published task carries the target view and the parts to mark.
- The task is an ordinary link to the shop's figure, so it works without scripts. With scripts, the page scrolls there, opens the right view and marks the parts.
- Diagrams on a page find each other through one small shared list in the explorer. If the shop isn't on the page, because a site split the document, the task doesn't look clickable, and the text version still names the parts.
- There's no zoom, because the two drawings aren't one inside the other. The scroll is instant with reduced motion on.
- The marks sit over the drawing, like the buttons that open parts, so playing a story doesn't erase them. They go away on Back, or when the reader closes the line above the drawing.
- In VS Code and Read, both diagrams are in the same article. Playground shows one diagram at a time, so it switches to the other.

Gantt charts don't play steps, so none of this goes into the player. The explorer gets about 1 KB and has room for it.

## Scope

| | |
| --- | --- |
| **Must** | Draw all 11 documentation examples, wide and on a phone. `%%@changes`, there and back. Text version. Author errors |
| **Should** | The way back: a part shows the tasks that change it. Phase 3 |
| **Won't, for now** | Editing by dragging bars. Links to diagrams in other files. Working out which tasks are late: the file doesn't say when work really finished. Playing a plan through time, with the system changing along the way. That last one could be the best part, and it needs the rest to exist first |

## Phases

| Phase | Someone can | Done when |
| --- | --- | --- |
| 0. Mock | See it | Riley says yes |
| 1. Chart | Read any Gantt chart in Relay's style | All 11 examples and the 121 valid test cases draw, or name a limit. Someone has looked at each example |
| 2. Links | Click a task and land on what it changes | The example above works both ways, by mouse, touch and keyboard, on a published page, in Read, VS Code and Playground. The landing page or a guide shows it |
| 3. The way back | Open Payments and see "Planned: Move to the new card provider, 11 to 22 January" below the drawing | It's in the text version too, and a system with no plan looks the same as before |

**Limits:** 60 tasks, 12 sections, 6 parts for each task.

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
| Going to the map with parts marked is better than going straight inside the part | Medium | The mock shows both. The map gives a newcomer the surroundings |
| Authors will add the line | Medium | The agent guide can suggest it when a document has both |

## Tests

- Clicking a task opens the right view with only its parts marked, and Back returns focus to that task and the old scroll position.
- The link works with scripts off.
- Parts in two different views open the one that holds both.
- Renaming Payments updates `%%@changes` in the plan.
- A plan built in Tokyo and one built in Chicago have the same dates.
- A plan with no start date publishes the same bytes on two different days, with a warning.
- At 328 px, a one-day task in a year-long plan can still be seen and tapped.
- A page opened next month shows today's line in the right place.
