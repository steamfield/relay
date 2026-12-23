# Plan: State, ER and class diagrams

**Status:** proposed, 22 December 2026. Not started. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Needs [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids), and [nested groups, link ends and author colors](mermaid-flowcharts.md#phase-2-shapes-links-groups-and-colors).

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

**Each type starts with a mock Riley approves,** one example at desktop and phone width.

## What they share

All three are parts, links and groups, so they use the flowchart's `View`, ELK layout, phone stack, explorer and rename. `View.type` says which one it is. Each type has one file in `source/mermaid/`.

What's new is shared by ER and class: a part with rows of text. A status board's rows today are IDs of other parts, so this is a new field, `lines`, and not an extension of `rows`. It's an ordered list of sections, each with rows of up to three cells. Measuring, drawing, the payload check and the text version each learn it once.

A part with more than ten rows shows the first ten and "6 more", and the text version has them all. Tall parts are what make these drawings unreadable on a phone.

## Phase 1: State diagrams

| Mermaid | Relay |
| --- | --- |
| State, with a description | Rounded part, description as the subtitle |
| `[*]` | A filled dot for the start and a ringed dot for the end. One each per level |
| Transition, with its text | Link with a label |
| Composite state | Group, up to four deep. It can also be opened, like any group |
| `<<choice>>` | Small diamond. Its question is on the links out |
| `<<fork>>`, `<<join>>` | A bar across the flow |
| `--` | Regions side by side in the group, or stacked on a phone, with a hairline between |
| Notes | A note next to its state |
| `direction`, `classDef` | As in flowcharts |

A story walks through the states. `%%@send idle -> paid "Card approved"` takes the transition, and the state it reaches becomes the current one without a `%%@state` line. The state it left goes back to quiet. With concurrent regions there's one current state in each.

The marks have no name to write in a command, so `start` and `end` mean the marks at the top level, and `Shipping.start` the one inside Shipping. If a state is really called `start`, the name means the state.

**Done when** all 19 examples draw, and an order's life plays from start to end inside the shop's Orders part.

## Phase 2: ER diagrams

Entities are stores in Relay's terms, so they get the teal offset. Rows show the field's name, its type and a key mark. A comment goes in the text version.

Crow's feet are the standard, and someone who isn't an engineer can't read them. So each end of a link gets the crow's foot and a small word next to it: "one", "one or none", "many", "at least one". The text version says the whole sentence: "One customer places any number of orders." The mock has to show whether the words crowd the drawing. If they do, the legend explains the marks instead.

Solid and dashed lines (whether one entity depends on the other to exist) keep their style, and the text version says it. Subgraphs are groups.

**Done when** all 23 examples draw, and the shop's order store opens to its tables.

## Phase 3: Class diagrams

| Mermaid | Relay |
| --- | --- |
| Class, with fields and methods | Part with two sections of rows |
| `+ - # ~` | The word in the text version, the mark in the drawing |
| `<<interface>>` and other annotations | Subtitle |
| Generics, return types, static, abstract | Shown in the row. Static is underlined and abstract is italic, as in UML |
| Eight relations | Hollow triangle, filled diamond, hollow diamond, open arrow or nothing, on a solid or dashed line. The legend names those in use: "is a kind of", "is made of", "has", "uses" |
| Cardinality | Small text at the link's end |
| Lollipop interface | A small circle with its name |
| Namespaces | Groups, nested up to four |
| Notes, links, `direction`, colors | As in flowcharts |

**Done when** all 36 examples draw, wide and on a phone.

## Limits

30 parts and 60 links for state and class diagrams, 30 entities for ER, 40 rows in a part. State stories keep the flowchart's limits.
