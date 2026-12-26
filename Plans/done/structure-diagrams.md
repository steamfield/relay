# Plan: State, ER and class diagrams

**Status:** done, merged to local `main` 23 December 2026. [The delivery plan](mermaid-structure.md) has the order, the tests and what changed on the way. Decisions are in [RFC 032](../../RFCs/032-mermaid.md). Builds on [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids), and [nested groups, link ends and author colors](mermaid-flowcharts.md#phase-3-shapes-groups-and-colors).

## What someone gets

The three other types people use to describe a system, drawn by Relay: how something moves through its life, what data it keeps, and how its code fits together. Each reads as well as a Relay flowchart, on a phone too, and can sit inside a flowchart part. "Payments" can open to the states of a payment or the tables it owns.

| | State | ER | Class |
| --- | --- | --- | --- |
| Reads on a phone, text version, author checks, rename, colors | Yes | Yes | Yes |
| Can be inside a part | Yes | Yes | Yes |
| Its parts can open | Yes | Yes | Yes |
| Plays steps | Yes | No | No |

ER and class diagrams show structure, and nothing happens in them, so there's nothing to play. `%%@step` there is an error that says so.

All 19, 23 and 36 documentation examples of these types parse in Mermaid 13, and its test cases hold 141, 577 and 401 valid sources. As with flowcharts, those run as table tests.

**Each type starts with a mock,** one example at desktop and phone width. Riley approved the direction on 23 December 2026 and no longer signs off each one. The mocks are still what the built drawing is compared with, and [DESIGN.md](../../DESIGN.md#state-diagrams) has their rules.

| Mock | Light | Dark |
| --- | --- | --- |
| State, one thing at a time | [state](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state.html) | |
| State, with regions, split, join and notes | [state-regions](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state-regions.html) | [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state-regions-dark.html) |
| ER | [er](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er.html) | [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er-dark.html) |
| Class | [class](https://github.com/steamfield/relay/blob/research-archive/mocks/032/class.html) | [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/class-dark.html) |
| A flowchart, the sequence in it, the states in that | [mixed](https://github.com/steamfield/relay/blob/research-archive/mocks/032/mixed.html) | [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/mixed-dark.html) |

## What they share

All three are parts, links and groups, so they use the flowchart's `View`, ELK layout, phone stack, explorer and rename. `View.type` says which one it is. Each type has one file in `source/mermaid/`.

Five pieces of layout are new:

| Piece | For | What it takes |
| --- | --- | --- |
| Marks | State | Parts are at least 84 px wide and 48 tall, need a name, and fill the column on a phone. Start and end dots, fork bars and choice diamonds need a fixed small size, a name only for screen readers, and to be centered on a phone. A fork bar turns with the direction of the drawing, which can differ between wide and phone. Its length comes from the links that meet it, so it is set after routing. A join keeps room beside it for "1 of 2 here" |
| Rows | ER, class | A status board's rows are IDs of other parts, so this is a new field, `lines`: sections of rows with up to three cells. The first cell holds a visibility mark or up to three key marks, and is as wide as the most marks in that part. A method and its return type that don't fit on one row put the type on the next. A part with rows is at least 226 px wide, as boards are, so on a phone they go in one column |
| Text at a link's ends | ER, class | A link has one label today. ELK gets two more, and the phone's side lanes make room for them. A gap between parts has to hold both end words, the marks and the middle text: 185 px across, 80 to 88 px down. On a phone the words at a side lane go on the side away from the lane. The lane leaves about 60 px for the middle text, so longer text wraps, and where lanes overlap their texts sit at different heights |
| Reading direction | ER | Whether the first-named table is above or to the left. If it isn't, the link's text gets a small arrow. This is decided per layout, so wide and phone can differ |
| Attached notes | State, class | A note is placed above or beside its part. On a phone it is beside it if the column has room, otherwise below. A side lane has to clear it |

Each has its own layout tests before a type uses it.

A part with more than ten rows shows the first ten and "6 more", and the text version has them all. Tall parts are what make these drawings unreadable on a phone.

## Phase 1: State diagrams

| Mermaid | Relay |
| --- | --- |
| State, with a description | Rounded part. A single description is its name, as in Mermaid. With a name of its own, or several, they are the subtitle |
| `[*]` | A filled dot for the start and a ringed dot for the end. One each per level |
| Transition, with its text | Link with a label |
| Composite state | Group, up to four deep. It can also be opened, like any group |
| `<<choice>>` | Small diamond, "one or the other". The conditions are on the links out |
| `<<fork>>`, `<<join>>` | A short bar across the flow. The legend tells the two apart: "all of them start", "waits for all of them" |
| `--` | Regions stacked in the group, wide and on a phone, each in its own outline: "Together, 1 of 2". Mermaid gives regions no name. They are inner groups for drawing, so they count toward the four levels |
| Notes | A note next to its state |
| `direction`, `classDef` | As in flowcharts |

### Playing through states

A flowchart's story says what a part is doing: running, waiting, done. A state diagram's says where something is. Using the first for the second would put "Running" next to Paid and "Idle" next to everything else.

So a state diagram has a current state, drawn in action blue with the word "Now", as [the mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state.html) shows, and the words are "Now: Paid". `%%@send idle -> paid "Card approved"` takes a transition and moves it. `%%@state` is an error that points to `%%@send`.

| Situation | Rule |
| --- | --- |
| Before the first step | Nothing is current |
| Going against an arrow | An error. A flowchart allows it as a reply, and here it would show something that can't happen |
| Two transitions between the same states | `%%@send a -> b "skip"` picks the one with that text. If none matches, the error lists them |
| Arriving at a composite state | It's current, and so is the state its start leads to. With regions, one in each. The group's outline turns blue and only the states inside say "Now". The words name those: "Now: On its way and Invoice due" |
| Leaving a composite state | Everything inside stops being current |
| Choice | Passed straight through. `%%@send` names the choice as one stop, and the step's caption says why |
| Fork | Every state it leads to becomes current |
| Join | Each arriving branch waits there, and the bar turns blue with "1 of 2 here". The state it left is no longer current. The way out opens when all have arrived, and leaving earlier is an error |
| Start and end | `start` and `end` at the top level, `Shipping.start` inside Shipping, `Active.1.start` in its first region. If a state is really called `start`, the name means the state |

**Done when** all 19 examples draw, and an order's life plays from start to end inside the shop's Orders part.

## Phase 2: ER diagrams

Entities have no job color. They all keep data, so teal on every one would say nothing. Rows show the field's name, its type and a key mark. A comment goes in the text version.

Crow's feet are the standard, and someone who isn't an engineer can't read them. So each end of a link gets the crow's foot and a small word next to it: "one", "one or none", "any number", "at least one". The text version says the whole sentence: "One customer places any number of orders." [The mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er.html) shows that they fit at 328 px, so they are always drawn and the legend leaves the crow's feet out.

Solid and dashed lines (whether one entity depends on the other to exist) keep their style. The legend says "one can't exist without the other" and "each can exist alone", and the text version says which one depends. Subgraphs are groups.

**Done when** all 23 examples draw, and the shop's order store opens to its tables.

## Phase 3: Class diagrams

| Mermaid | Relay |
| --- | --- |
| Class, with fields and methods | Part with two sections of rows. Methods sit on a pale inset plate, with no rule between |
| `+ - # ~` | The mark in the drawing, plain words in the legend, and the word such as "private" in the text version |
| `<<interface>>` and other annotations | Subtitle |
| Generics, return types, static, abstract | Shown in the row. Static is underlined and abstract is italic, as in UML |
| Eight relations | Hollow triangle, filled diamond, hollow diamond, open arrow or nothing, on a solid or dashed line. The words are on the link and read toward the mark: "is a kind of", "acts as", "is part of", "belongs to", "knows about", "uses", "is linked to", "is related to". The author's own words replace them, and then the legend names the mark |
| Cardinality | Small text at the link's end, in the ER words where they fit |
| Lollipop interface | A small part with a plain link |
| Namespaces | Groups, nested up to four |
| Notes, links, `direction`, colors | As in flowcharts |

**Done when** all 36 examples draw, wide and on a phone.

## Limits

30 parts and 60 links for state and class diagrams, 30 entities for ER, 40 rows in a part. State stories keep the flowchart's limits.
