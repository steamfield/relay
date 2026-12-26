# Write a Relay diagram

Put a diagram in a `mermaid` fence in your Markdown, and Relay draws it.

A [flowchart](#flowcharts) shows the parts of a system and how they connect, and a [sequence diagram](#sequence-diagrams) who says what, in order. A [state diagram](#state-diagrams) follows one thing through its stages. An [ER diagram](#er-diagrams) shows what a system keeps, and a [class diagram](#class-diagrams) how its code fits together. A [Gantt chart](#gantt-charts) shows what happens when, and what it changes. There are also [charts, mindmaps, timelines and Git graphs](#charts-mindmaps-timelines-and-git-graphs).

Start with a flowchart:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
```

[Playground](https://relay.steamfield.io/playground/), VS Code, Cursor and the command draw it as written. Site builds need `%%@relay 1` by default.

## Flowcharts

Write a short ID for each part, then the name readers see in brackets. Links can repeat, double back or connect several parts with `&`. Use `<br/>` for line breaks and `title` in front matter to name the diagram.

```mermaid
flowchart LR
  order-api["Orders<br/>API"]-->cache & db[(Order store)]
  order-api-->|retry|order-api
  cache---|same network|db
```

Choose a [shape](#shapes) with `@`. Either end of a link can have an arrow, circle (`--o`), cross (`--x`) or nothing (`---`).

```mermaid
flowchart LR
  scan[Scanner] --o files@{ shape: docs, label: "Scanned pages" }
```

Group parts with `subgraph local[Your laptop]`, and finish with `end`.

On a wide page, `--->` skips a column, `---->` skips two, and `~~~` places a part after another without drawing a line. Phones ignore all three.

A thick arrow (`==>`) marks the main route, but not in a story, where heavy lines mean a part is held.

## Tell a story

After the graph, add `%%@relay 1`, then a step with a caption and the message it sends.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
```

Put an ID with anything but plain letters, digits, `_` and `-` in quotes: `%%@send "api.v2" -> db`. When two links join the same parts, name one and send along it with `via`:

```mermaid
flowchart LR
  till[Till] card@-->|card| bank[Bank]
  till -->|cash| bank
  %%@relay 1
  %%@step pay "The customer pays by card"
  %%@send till -> bank via card "Charge"
```

### Wait, then reply

`%%@state` sets a part to `idle`, `running`, `waiting`, `done` or `failed`, with an optional reason. It changes when the step's messages arrive and lasts until you set it again. The sender comes first, so a reply is `lab -> desk` even though the graph draws `desk --> lab`. `%%@poster` picks the step shown before play.

```mermaid
flowchart LR
  desk[Help desk] --> lab[Repair lab]
  %%@relay 1
  %%@poster quoted
  %%@step ask "The help desk asks for a quote"
  %%@send desk -> lab "Quote?"
  %%@state desk waiting "For the lab's quote"
  %%@step quoted "The lab sends its price"
  %%@send lab -> desk "Quote"
  %%@state desk done
```

### Refuse, release, try again

Add `blocked` after a label when the receiver turns the message away. `%%@owner lock docs` shows that Docs holds the lock, and `-` releases it. Release a part before another takes it.

```mermaid
flowchart LR
  docs[Docs deploy] --> lock[Deploy lock]
  site[Site deploy] --> lock
  %%@relay 1
  %%@step take "Docs takes the lock"
  %%@send docs -> lock "Acquire"
  %%@owner lock docs
  %%@step refused "Site is refused while Docs holds the lock"
  %%@send site -> lock "Acquire" blocked
  %%@state site waiting "For the lock"
  %%@step release "Docs finishes and releases the lock"
  %%@owner lock -
  %%@step retry "Site tries again and gets the lock"
  %%@send site -> lock "Acquire"
  %%@owner lock site
  %%@state site running
```

## Sequence diagrams

Each participant has a short ID, then the name readers see. Use `actor` for a person. A message goes from the ID on the left to the one on the right, and a dotted arrow (`-->>`) is a reply.

```mermaid
sequenceDiagram
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider
  %%@relay 1
  %%@step charge "Payments asks the bank to charge the card"
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  %%@state payments waiting "For the bank's answer"
  %%@step answer "The bank answers"
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
    %%@state payments done
  else Declined
    bank-->>payments: Declined
  end
```

Put `%%@relay 1` before the first message. Alone, it plays the messages one by one. A step plays the messages under it, without `%%@send`. Put `%%@state` under the message that causes it, and say what the part waits for.

`alt` and `else` show what can happen instead. The drawing shows both branches and the story plays the first. To play the other, write `%%@take` on its own line under `else Declined`.

`#` starts a comment in a sequence, so write `#35;` in a message. Color a `box` or `rect` with a name such as `lightblue`, not `#f4a6a0`.

## State diagrams

Each arrow is something that can happen next, and `[*]` is the start or the end.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Review : ready
  Review --> Draft : needs changes
  Review --> Published : approved
```

Braces put states inside another, and `--` separates things that happen at the same time. For a decision, write `state check <<choice>>` before a link uses `check`. `<<fork>>` splits and `<<join>>` waits for every path.

```mermaid
stateDiagram-v2
  state "In progress" as busy {
    [*] --> Packed
    --
    [*] --> Invoiced
  }
  [*] --> Ordered
  Ordered --> busy : in stock
  note right of Ordered : Can be cancelled
```

A semicolon ends the text after a colon, so write `#59;` for one.

To play it, send along the arrows. `start` is the `[*]` outside all braces.

```mermaid
stateDiagram-v2
  state check <<choice>>
  [*] --> Received
  Received --> check
  check --> Repair : worth fixing
  check --> Recycled : too old
  state Repair {
    [*] --> Waiting
    Waiting --> Fixing : part arrives
  }
  %%@relay 1
  %%@step arrive "The laptop arrives"
  %%@send start -> Received
  %%@step decide "It's worth fixing, but needs a part"
  %%@send Received -> check
  %%@then
  %%@send check -> Repair
  %%@step fix "The part arrives and the repair starts"
  %%@send Waiting -> Fixing
```

A send starts where something is now and follows the arrow's direction. `%%@then` makes the next move in the same step, because a step can't stop on a choice. Entering Repair moves on to Waiting by itself.

## ER diagrams

A link such as `Customer ||..o{ Order : places` reads "One customer places any number of orders". At the right end, `||` means one, `o|` one or none, `o{` any number and `|{` at least one. Turn them around for the left end, as in `}o`.

Use `..` when both can exist alone and `--` when one can't exist without the other. In braces, write each field's type, then its name. `PK` tells records apart, `FK` points to another table and `UK` is never repeated.

```mermaid
erDiagram
  customer["Customer"] {
    int id PK
    string email UK "Where the receipt goes"
  }
  order["Order"] {
    int id PK
    int customer_id FK
  }
  customer ||..o{ order : places
  order ||--|{ "Order line" : contains
```

A table or class draws ten rows and counts the rest. The text version has them all. ER diagrams have no steps.

## Class diagrams

Keep these for readers who work on the code. Relay writes the meaning on each link, unless you put your own words after a colon. `--|>` says "is a kind of", `..|>` "acts as", `--*` "is part of", `--o` "belongs to", `-->` "knows about" and `..>` "uses".

List fields, then methods with parentheses. `+` means anyone can use it and `-` only the class itself. Quotes at the ends of a link say how many.

```mermaid
classDiagram
  class PaymentMethod {
    <<interface>>
    +pay(amount) Receipt
  }
  class Card {
    -String lastFour
    +pay(amount) Receipt
  }
  Card ..|> PaymentMethod
  Order ..> PaymentMethod
  Customer "1" --> "0..*" Order : places
```

Class diagrams have no steps.

## Gantt charts

Use a plan for work with dates. A task can lead to the parts of a system it changes.

```mermaid
gantt
  title New delivery company
  excludes weekends
  %%@relay 1
  %%@view plan
  %%@changes labels parcels.packing.printer
  %%@changes move parcels.courier parcels.tracking
  Print the new labels :labels, 2027-01-04, 5d
  Move to the new company :move, after labels, 10d
```

After the colon come the task's ID, its start and its end. The first task needs a start. `5d` is five days, `excludes weekends` skips Saturday and Sunday, and `after labels` waits for that task to finish. An end can be a date too: the first day after the task, or its last day if the chart says `inclusiveEndDates`.

`%%@view plan` names the plan, so readers can come back to it. `%%@changes` takes the task's ID, then up to six paths, starting with the name in the system's `%%@view`:

```mermaid
flowchart LR
  orders[Orders] --> packing[Packing] --> courier[Delivery company]
  courier --> tracking[Tracking page]
  %%@relay 1
  %%@view parcels "Parcels"
```

```mermaid
flowchart LR
  orders[Orders] --> shelves[Shelves] --> printer[Label printer]
  printer --> courier[Delivery company]
  %%@relay 1
  %%@view parcels.packing
```

`parcels.packing.printer` is inside Packing, so its task opens Packing.

Clicking the second task leads to Parcels, where both parts have a “Changes” tag and a button leads back. Parcels lists the task under its drawing.

A path that leads nowhere is an error. This is what `%%@changes move parcels.currier` gives:

```text
E_REFERENCE There is no parcels.currier in this document. Did you mean parcels.courier?
```

Tags go before the ID, as in `:active, move, after labels, 10d`. `active` means under way, `done` finished and `crit` critical. `:milestone, launch, 2027-01-22, 0d` is a key date. Keep the `0d`. A plan has no steps.

## Charts, mindmaps, timelines and Git graphs

Pie charts show a few shares of a whole.

```mermaid
pie
  title Why parcels are late
  "Bad weather" : 42
  "Wrong address" : 30
```

XY charts compare amounts, or show them over time. Write the axis first, then a `bar` or `line` with one value for each name.

```mermaid
xychart
  title "Orders a day"
  x-axis [Jan, Feb, Mar]
  bar "Orders" [120, 150, 180]
  line "Goal" [130, 140, 150]
```

Mindmaps sort ideas under one topic. Indent each under its parent.

```mermaid
mindmap
  Shop
    Orders
      Refunds
    Delivery
```

Timelines tell what happened in each period. For tasks with an end date, use a Gantt chart.

```mermaid
timeline
  2025 : First order : First van
  2027 : Second warehouse
```

Git graphs show branches and merges, for people who use Git.

```mermaid
gitGraph
  commit id: "Checkout"
  branch refunds
  commit id: "Refund form"
  checkout main
  merge refunds tag: "v1.2"
```

These have no steps, and nothing opens inside them. Of Relay's commands they take only `%%@relay 1`, `%%@view` and `%%@summary`, after the first line.

## Colors

Define a color with `classDef`, mark parts with `:::`, and always say what it means with `%%@legend`.

```mermaid
flowchart LR
  shop[Shop] --> payments[Payments]:::down --> bank[Card provider]
  classDef down fill:#f4a6a0
  %%@relay 1
  %%@legend down "Down right now"
```

`:::red` and `:::green` need no `classDef`. `fill` colors a part, `stroke` its outline and `color` its words.

## Screen readers

`accTitle:` names a diagram and `accDescr:` describes it for people who can't see it. Mindmaps have neither.

## Open a part

Any type can go inside a part, participant, state, table, class or task. A plan's section can't hold one, nor can a task with `%%@changes`. Name the outer diagram with `%%@view`, then put the inside of `lab` in a following fence as `repairs.lab`, with no prose between them.

```mermaid
flowchart LR
  desk[Help desk] --> lab[Repair lab] --> records[(Records)]
  desk --> app[Booking app]
  %%@relay 1
  %%@view repairs "Repairs"
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view repairs.desk
  desk->>lab: Can you fix this?
  lab-->>desk: Ready on Friday
```

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Fixing : part arrives
  %%@relay 1
  %%@view repairs.lab
```

```mermaid
erDiagram
  Customer ||..o{ Repair : "asks for"
  %%@relay 1
  %%@view repairs.records
```

```mermaid
classDiagram
  Booking --> Customer
  %%@relay 1
  %%@view repairs.app
```

In the sequence, `lab` is the Repair lab outside, because flowcharts and sequences share their neighbors' IDs. A sequence takes both lines before its first message, the other types at the end.

## Limits and errors

A flowchart can have 60 parts, 100 links and 16 groups, or 24, 40 and 6 with a story. A sequence can have 12 participants and 60 messages.

A state diagram can have 30 states and 60 links, or 24 and 40 with a story. An ER or class diagram can have 30 tables or classes and 60 links, with 40 rows in each. A Gantt chart can have 60 tasks and 12 sections.

A pie can have 24 slices, an XY chart 8 series of 60 values, a mindmap 60 topics, a timeline 40 periods and a Git graph 100 commits.

An error gives a code, a line and a repair. Renaming a part doesn't change captions, so update those yourself.

## Other Mermaid viewers

They treat `%%` lines as comments and show each diagram separately, without playback. The shapes `browser`, `bucket`, `composite`, `console`, `directory`, `folder`, `person` and `bpmn-…` need Mermaid 12. A diagram written inside a part, as in `mermaid lab["Repair lab"] { … }`, needs Mermaid 13.

## Shapes

Use any name below in `a@{ shape: doc, label: "Receipt" }`. `icon` and `img` keep only the label.

Outline | Mermaid shape names
--- | ---
Rectangle | `rect`, `proc`, `process`, `rectangle`, `console`, `browser`, `person`, `text`, `bpmn-activity`, `tag-rect`, `tagged-rectangle`, `tag-proc`, `tagged-process`, `notch-rect`, `card`, `notched-rectangle`, `icon`
Rounded | `rounded`, `event`, `state`, `delay`, `half-rounded-rectangle`, `cloud`
Pill | `stadium`, `terminal`, `pill`
Circle | `circle`, `circ`, `sm-circ`, `start`, `small-circle`, `f-circ`, `junction`, `filled-circle`, `cross-circ`, `summary`, `crossed-circle`, `fork`, `join`, `anchor`, `bang`, `bpmn-start`
Double circle | `dbl-circ`, `double-circle`, `doublecircle`, `fr-circ`, `stop`, `framed-circle`, `bpmn-intermediate`, `bpmn-boundary`, `bpmn-end`
Diamond | `diam`, `decision`, `diamond`, `question`, `choice`, `bpmn-gateway`
Hexagon | `hex`, `hexagon`, `prepare`, `notch-pent`, `loop-limit`, `notched-pentagon`
Store | `cyl`, `db`, `database`, `cylinder`, `lin-cyl`, `disk`, `lined-cylinder`, `bow-rect`, `stored-data`, `bow-tie-rectangle`, `datastore`, `data-store`, `bucket`, `bpmn-data-store`, `win-pane`, `internal-storage`, `window-pane`
Queue | `h-cyl`, `das`, `horizontal-cylinder`
Slanted | `lean-r`, `lean-right`, `in-out`, `lean-l`, `lean-left`, `out-in`, `trap-b`, `priority`, `trapezoid-bottom`, `trapezoid`, `trap-t`, `manual`, `trapezoid-top`, `inv-trapezoid`, `sl-rect`, `manual-input`, `sloped-rectangle`, `curv-trap`, `curved-trapezoid`, `display`, `flip-tri`, `manual-file`, `flipped-triangle`, `bolt`, `com-link`, `lightning-bolt`, `tri`, `extract`, `triangle`, `hourglass`, `collate`, `odd`
Document | `doc`, `document`, `tag-doc`, `tagged-document`, `lin-doc`, `lined-document`, `flag`, `paper-tape`, `bpmn-data`
Stack | `st-rect`, `procs`, `processes`, `stacked-rectangle`, `docs`, `documents`, `st-doc`, `stacked-document`, `folder`, `directory`
Framed | `fr-rect`, `subprocess`, `subproc`, `framed-rectangle`, `subroutine`, `composite`, `lin-rect`, `lined-rectangle`, `lined-process`, `lin-proc`, `shaded-process`, `div-rect`, `div-proc`, `divided-rectangle`, `divided-process`
Note | `note`, `comment`, `brace`, `brace-l`, `brace-r`, `braces`, `bpmn-annotation`
