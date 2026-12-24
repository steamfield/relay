# Diagram source

Use a `mermaid` fenced code block in Markdown. Pass just its contents when using JavaScript. In a flowchart, [state diagram](#state-diagrams), [ER diagram](#er-diagrams) or [class diagram](#class-diagrams), optional instructions follow the graph. In a [sequence diagram](#sequence-diagrams), settings go before the first message. In a [Gantt chart](#gantt-charts) or a [chart Mermaid draws](#charts-mermaid-draws), instructions can go anywhere after the header. Write each instruction as a full-line comment. Relay owns the meaning of `%%@` in selected blocks. It does not change the Mermaid specification.

## A complete example

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]

  %%@relay 1
  %%@poster waiting
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@state api running
  %%@step waiting "The API waits for the store"
  %%@send api -> jobs
  %%@state api waiting "Awaiting write"
  %%@state jobs running
  %%@step saved "The store confirms the write"
  %%@send jobs -> api "Saved"
  %%@state jobs done
  %%@state api done
```

To show a second attempt, insert this step immediately before `saved`. The store continues running. The change does not create a second store or a second path.

```text
  %%@step retry "The API retries the same write" for 4000ms
  %%@send api -> jobs
  %%@state api waiting "Second attempt"
```

## Supported graph language

Relay reads a flowchart with Mermaid 13.0.0's own parser, so the graph has to be valid Mermaid 13. Mermaid's [flowchart syntax](https://mermaid.js.org/syntax/flowchart.html) is the reference for the forms below. Relay draws these and [refuses the rest](#what-relay-refuses) at the exact token.

| Form | What it means |
| --- | --- |
| `flowchart LR`, `graph TD`, `flowchart` | The first line after any front matter, directives and comments. The direction is `LR`, `RL`, `TB`, `TD` or `BT`. `TD` is `TB`, and so is a header without a direction. A wide drawing keeps the direction when its column has room. |
| `api`, `api[Orders API]`, `api(Orders API)` | A part. Without a label its name is its ID. Parentheses ask for rounded corners. |
| `db[(Orders)]`, `pick{Available?}` | A store and a decision. |
| `files@{ shape: docs, label: "Files" }` | A part with a [named shape](#shapes). |
| `a --> b --> c`, `a & b --> c & d` | Links. `&` links every part on its left to every part on its right. Spaces around a link are optional, and a link can continue on the next line. |
| `a -.-> b`, `a ==> b` | A dotted link and a thick one. The dashes carry no timing. |
| `a --- b`, `a --o b`, `a --x b` | A link that ends with nothing, a circle or a cross. |
| `a <--> b`, `a o--o b`, `a x--x b`, `a o--x b` | Marks at both ends, in any pair, also on dotted and thick links. The text under the drawing names each circle and cross. |
| `a -->\|lookup\| b`, `a -- lookup --> b` | A link with text. |
| `a ---> b`, `a ----> b` | A longer link. On a wide page it skips one column, or two. More dashes add nothing. `-..->` and `===>` work the same way. A phone ignores the extra length. So does a diagram whose links ask for more than 20 extra columns altogether, or more than ten when it has more than 24 parts or 40 links. |
| `a ~~~ b`, `a ~~~~ b` | An invisible link. It places `b` after `a` on a wide page, or one column further, and draws nothing. A label on it is `W_IGNORED`. |
| `a pay@--> b` | A link with an [ID of its own](#links-between-the-same-parts). |
| `subgraph local[Your laptop]`, members, `end` | A named group, up to four levels deep. A group must contain at least one part, directly or in another group. `subgraph one` uses `one` for both ID and title. Mermaid assigns an ID to `subgraph Some title` or `subgraph "Two words"`. Give a group an explicit ID to keep it stable as groups move. |
| `pay:::broken`, `class pay,bank broken` | Give one or more parts a [named color](#colors-and-the-legend). |
| `click pay "/help/payments"` | Give a part a [web link](#web-links). |
| `%% comment` | A comment on a line of its own. |

Put statements on separate lines, or separate them with `;`. Case matters. Give a part one label or shape, and use its bare ID everywhere else: a second declaration is `E_CONFLICT`. Parts and groups share one set of IDs. Cycles between parts are fine.

A part belongs to the innermost group that names it. If two separate groups name it, the first keeps it and the second gets a warning. You can link to a part before its group appears. A link inside one group can also put another group inside it when it names that group.

Write `direction TB` inside a group to give it its own direction. The last direction wins. A link between a member and the outside cancels that direction, including when the member is in a nested group. A link from outside to the group’s own outline leaves its direction alone.

### IDs

Any ID Mermaid accepts works: `api-gateway`, `api.v2`, `2fa` and `café` are all fine. An ID can't hold a space, a bracket or an arrow.

A command takes an ID bare when it has only ASCII letters, digits, `_` and `-`. Put any other ID in double quotes: `%%@send api-gateway -> "api.v2"`. The same goes for each ID in a view path, as in `shop."api.v2"`. The graph itself never quotes an ID.

Mermaid keeps some words for itself. `end`, `subgraph`, `graph` and `flowchart` as an ID are `E_SYNTAX`. So that a later bare reference can't lose its link, `style`, `linkStyle`, `class`, `classDef`, `interpolate`, `click`, `call` and `href` are `E_UNSUPPORTED` as part IDs, and `default` and `interpolate` as group IDs. The repair suggests a free ID, such as `style_id`. Only the exact spelling counts, and a label can say anything: `style_id[style]`.

An `x` or an `o` that touches a link can be read as the link's end. Put a space between them: `x --> b` and `a --- ops` work, `x-->b` and `a---ops` don't.

Step IDs are stricter: ASCII letters, digits and `_`, starting with a letter, and none of `end`, `subgraph`, `graph`, `flowchart` and `direction`.

### Links between the same parts

A link can start or end on a part or a group. Use the group ID alone. A second label there gives a warning and the group keeps its title. Two parts can have several links, and a part can link to itself. Links in opposite directions are separate links.

An ID before `@` names a link, so a story can say which one it uses with `via`:

```mermaid
flowchart LR
  till[Till] card@-->|card| bank[Bank]
  till cash@-->|cash| bank
  bank -->|settle| bank
  %%@relay 1
  %%@step pay "The customer pays by card"
  %%@send till -> bank via card "Charge"
  %%@step settle "The bank settles its accounts"
  %%@send bank -> bank
```

Without `via`, a send takes the first link from the sender to the receiver, or else the first one the other way. `via` comes before the message and takes a link in either direction. It accepts only an ID the author wrote, quoted by the rule for parts, and anything else is `E_REFERENCE`. When two links have the same ID, the first keeps it and the other has none, which is Mermaid's rule. A link's ID can't also be used as a part.

### Names and link text

`<br/>` starts a new line in a part's name and in link text. Where a name has room for one line, such as a status row or the walkthrough, the break becomes a space.

Quote a label that holds brackets: `a["Pay (card)"]`. Entity codes such as `#quot;` and `&amp;` become their characters. A Markdown label, `` a["`**Pay** now`"] ``, loses its marks for bold and italic and keeps the words. Other HTML, links and lists in a label are `E_UNSUPPORTED`.

A part's name and a link's text can have 80 characters each, counting a break as one, and link text can have five lines. More is `E_LIMIT`. A group's title is one line of up to 80.

### Shapes

Relay maps every Mermaid 13 flowchart shape name to one of 14 outlines. The [author guide](docs/author-guide.md#shapes) lists all the names. Write `a@{ shape: doc, label: "Receipt" }` or use brackets where available.

| Brackets | Outline |
| --- | --- |
| `a[Pay]`, `a(Pay)`, `a([Pay])`, `a(-Pay-)` | Rectangle, rounded rectangle, then two ways to draw a pill |
| `a((Hub))`, `a(((End)))` | Circle, double circle |
| `a{Ready?}`, `a{{Prepare}}` | Diamond, hexagon |
| `a[(Orders)]`, `a[[Charge]]` | Store, framed rectangle |
| `a[/Input/]`, `a[\Input\]`, `a[/Input\]`, `a[\Input/]`, `a>Input]` | Slanted |

A horizontal cylinder (`das`) draws a queue. A setting for an icon or image (`icon` or `img`) draws a rectangle with the label. Relay reports `W_IGNORED` once per kind of picture. An unknown shape name gives `E_SYNTAX` at the name.

A note says something about the system and isn't a part of it. `%%@kind`, `%%@rows`, `%%@owner` and `%%@state` on a note are `E_CONFLICT`. The number of parts inside another part leaves notes out, and a view can't hold only notes.

```mermaid
flowchart LR
  scan[Scanner] --> files@{ shape: docs, label: "Scanned pages" }
  why@{ shape: note, label: "Deleted after 30 days" } -.- files
```

### Front matter and directives

The `title` in front matter names the diagram, unless `%%@view` gives it a title. Relay ignores the other keys and every `%%{…}%%` directive, colors and layout included. It reports each kind once, as a `W_IGNORED` warning at the first one:

```mermaid W_IGNORED
---
title: Shop
config:
  theme: forest
---
flowchart LR
  shop[Shop] --> pay[Payments]
```

A view inside a part is titled by that part, so a front matter title there is `W_IGNORED` too. `compile` returns a drawing without its warnings. Use `prepareDocument` or `validateDocument` to see them.

### Colors and the legend

Give a color a name, mark the parts that share it, then tell readers what it means.

```mermaid
flowchart LR
  shop[Shop] --> pay[Payments]:::broken --> bank[Bank]
  classDef broken fill:#f4a6a0
```

To explain the pink background, add these two lines below the graph.

```text
  %%@relay 1
  %%@legend broken "Down right now"
```

Write `class pay,bank broken` to mark several parts at once. You can put the definition before or after the parts. For a ready-made color, use `:::red` or `:::green`. A [team swatch](docs/install.md#named-colors-for-authors) can replace either one. A `classDef` in this diagram takes precedence over both. If nobody defines the name, the drawing keeps its usual colors and the author gets a note.

Choose each property separately. `fill` colors a part, `stroke` its outline and `color` its words. A group's fill and outline belong to the group alone. Relay fades the fill of a group, a sequence box or a `rect` when the links and words on it would be hard to see. Use a color name such as `salmon` or a hex value such as `#f4a6a0`. A translucent color such as `#ff000080` blends with the page. An unreadable value, a variable, a gradient or a URL gives `E_SYNTAX`.

1. Start with Relay's colors and any choices the team made for the site.
2. Set a starting color for all parts with `classDef default fill:ivory,stroke:gray`.
3. Apply named classes. With that default, Payments turns pink and keeps the gray outline.
4. Set individual properties with `style pay stroke:maroon`. This changes only the outline. Within each of these levels, the last setting for a property wins.

For links, `linkStyle default stroke:navy` sets the starting line and arrowhead color. A class can name a written link ID, as in `a pay@--> b` followed by `class pay slow` and `classDef slow stroke:purple`. A numbered rule like `linkStyle 0,2 stroke:teal` takes precedence on the first and third links. Count from zero in source order, including parallel links, every pair made by `&` and invisible links.

In a story the fill shows at the edge of the part. A state such as waiting takes precedence while it lasts. If words or lines would be hard to see, Relay substitutes a readable color and reports `W_CONTRAST` for that mode.

Put `%%@legend` after the marker and any `%%@view`, before the first step. Give each name one line with up to 60 characters of quoted text. The legend keeps the order you write, up to 24 entries. It shows the class color even when a `style` changes one part. A class without an explanation gets a note and no legend entry. An unknown name gives `E_REFERENCE`, a repeated one gives `E_CONFLICT`, and a longer label or list gives `E_LIMIT`.

Relay leaves out fonts, sizes, animation, line widths, dash patterns and other style properties. Use `==>` for a heavy link and `-.->` for a dotted one. A `style` for a missing part leaves the part out. Each kind of omission gives one `W_IGNORED` at its first occurrence, listing the lines when it occurs more than once.

### Web links

Write `click pay "/help/payments"` or `click pay,bank href "https://example.org/help"`. The name becomes a link that works without scripts. If the part opens another diagram, opening it takes precedence and the web link stays in the text version. Relay uses the last address for each part and leaves out tooltips and window targets.

Use `https:`, `http:`, `mailto:` or a relative address such as `../guide`, `/help`, `?page=2` or `#fees`. The limit is 2,048 characters. Relay checks character references too. A network path like `//example.org`, an address with spaces or control characters, or another scheme gives `E_UNSUPPORTED`. A missing part gives `E_REFERENCE`. Relay never runs callbacks such as `click pay call show()`. It lists them together in one `W_IGNORED`.

### Text for screen readers

Use `accTitle: Checkout` to give the figure a label in place of its title. Use `accDescr: The shop asks the bank to charge the card` to introduce the list of parts and links. A description can span several lines inside `accDescr { … }`. The last nonempty value wins. A label can have 80 characters and a description 300.

### What Relay refuses

These are valid Mermaid that Relay doesn't draw. Each is `E_UNSUPPORTED`:

- a link from a group to itself
- settings on a link, such as `e1@{ animate: true }`
- a diagram type without a section on this page, such as `journey` or `quadrantChart`

```text E_UNSUPPORTED
flowchart LR
  start([Start]) e1@--> pay[Payments]
  e1@{ animate: true }
```

In a block without `%%@relay`, `E_UNSUPPORTED` and `E_LIMIT` are warnings and the block stays with the host's Mermaid. The rest of the document still draws. With the marker it's an error, so nothing the author wrote disappears without a word.

### Route emphasis

For a static flowchart containing `==>`, emphasize only those explicit links. Without any, automatic emphasis is allowed only when the **entire** graph forms a single directed chain of at least two nodes with exclusively solid edges. Check connectivity, a unique start and end, and one incoming and outgoing edge per interior node. Branches, joins, cycles, dotted paths and disconnected graphs stay neutral. Source order, route length and labels never decide importance. Layout may align a branch without giving it semantic weight.

In a story, reserve heavy ink for active ownership, always paired with a lock and holder. Keep authored `==>` in the source and use it as an alignment preference only. Draw it at resting weight until an actual hold exists. Explain this distinction in the author guide. Adding a story must never fabricate a hold. An ordinary Mermaid viewer still sees the authored thick edge.

## Sequence diagrams

Start with `sequenceDiagram` after any front matter, directives and comments. Each message goes from the name on the left to the name on the right. Read from top to bottom.

```mermaid
sequenceDiagram
  actor buyer as Customer
  participant shop as Shop
  %%@relay 1
  %%@subtitle shop "Online orders"
  autonumber
  buyer->>shop: Place order
  shop->>bank: Charge card
  bank-->>shop: Approved
  shop-->>buyer: Order confirmed
```

A participant gets a column the first time it appears, even in a message. Here the bank gets the third column. You can declare participants without any messages. A header alone is an error.

Write the ID first and the name after `as`, as in `participant L as Long name`. Mermaid reads `participant Long name as L` as one name and Relay warns about it. A later alias replaces the earlier one in the same column. IDs can include spaces, hyphens, dots and slashes, but no tabs. Follow the [quoting rules](#ids) in Relay commands, as in `%%@kind "card provider" external`.

Use `actor` for a person. A declaration can also give a type and a name together, as in `participant jobs@{ "type": "queue", "alias": "Print jobs" }`. The types `actor`, `queue` and `collections` draw a person, a queue and a stack. Both `database` and `entity` draw a store. The types `participant`, `boundary` and `control` draw a plain part. An unknown type draws a plain part with a warning.

### Messages

Write a colon after the receiver, even for an empty message. Text after the colon keeps any further colons, arrows and `%%@` marks. A `wrap:` or `nowrap:` at the start is a setting for Mermaid, and only the first one is left out of the text. Use `<br/>` for a new line and `#59;` for a semicolon. A `#` starts a comment, so write `#35;` for one. Relay warns when the comment looks like part of the text, as in `Order #42`. This goes for titles, names, notes, headings, boxes and menu links too. Inside `@{ … }`, put the name in double quotes instead. A literal semicolon starts another statement. Two messages between the same participants get separate lines, and a message to the sender itself makes a loop.

| Solid | Dotted | Ends |
| --- | --- | --- |
| `->>` | `-->>` | Arrow at the receiver |
| `->` | `-->` | No heads |
| `-x` | `--x` | Cross at the receiver |
| `-)` | `--)` | Open head at the receiver, for a message sent without waiting |
| `<<->>` | `<<-->>` | Arrows at both ends |
| `-\|\`, `-\\` | `--\|\`, `--\\` | Upper half at the receiver |
| `-\|/`, `-//` | `--\|/`, `--//` | Lower half at the receiver |
| `/\|-`, `//-` | `/\|--`, `//--` | Upper half at the sender |
| `\\|-`, `\\-` | `\\|--`, `\\--` | Lower half at the sender |

Dotted lines show replies. A chain of messages keeps its ordinary weight. Use `autonumber` to show message numbers, or `autonumber 10 5` to start at 10 and count by 5. Counting continues while `autonumber off` hides the numbers.

### Sequence settings

A `title:` or `title` line replaces the title in front matter. The last title wins. Use `accTitle:` and `accDescr:` for a screen reader. A description can span several lines inside `accDescr { … }`.

For Relay settings, put `%%@relay 1` first, then an optional `%%@view`, then any `%%@summary`, `%%@legend`, `%%@kind`, `%%@subtitle`, `%%@same` and `%%@poster` settings. Put them all after the header, before the first message or story command. Participant declarations can go between them.

Use `box red Bank` to color the area around a set of participants or `rect blue` behind a set of messages. A hex color doesn't work here, because Mermaid reads `#` as the start of a comment. Relay warns with `W_IGNORED`. Close each with `end`. A heading can also take a color such as `rgb(230, 240, 255)`. In a sequence, `%%@legend blue "In progress"` names the color word from a box or rect. Put it before the first message even if the color comes later.

The text version lists named addresses from `link` and `links`. It uses the same [address rules](#web-links) as a flowchart and skips unsafe or unnamed entries with a warning.

A participant or a box with a unique name can open another diagram. Its name shows how many parts or messages are inside.

### Playing a sequence

Without `%%@relay 1`, a sequence is a still. Add that line to play one message every 1800 ms. Each message travels for 700 ms. Relay names the steps `message-1`, `message-2` and so on, and makes captions from the visible names and message text, such as “Shop to Bank: Pay”. Without text the caption is “Shop to Bank”.

```mermaid
sequenceDiagram
  %%@relay 1
  %%@step pay "Pay for the order"
  Shop->>Bank: Pay
  %%@state Shop waiting "For approval"
  %%@step answer "The bank answers"
  alt Approved
    Bank-->>Shop: Approved
    %%@state Shop done
  else Declined
    Bank-->>Shop: Declined
    %%@state Shop failed
  end
```

To write your own captions, put the first `%%@step` before the first message that plays. A step holds the messages up to the next step. Each message starts as the previous one arrives. A `%%@state` takes effect on the preceding arrival, or at step entry if it comes before the first message of the step. A step without messages is a pause. Written steps follow the [usual timing rules](#time-and-state), including `for 4000ms`. A sequence can play up to 60 steps and eight successive messages or parallel rounds per step.

The message lines give the order, so Relay refuses `%%@send` and `%%@then`. Sequences also refuse `%%@rows` and `%%@owner`. By default the still shows every branch and state label. Use `%%@poster answer` or an automatic step ID to show a settled step instead.

### Choosing branches

Put `%%@take` on its own line anywhere inside the branch to play. Only one is allowed per block.

| Block | What plays |
| --- | --- |
| `alt` | The first branch unless another holds `%%@take`. |
| `opt`, `loop` | The body once. Only `opt` accepts `%%@take`. |
| `critical` | The body, followed by the option holding `%%@take`, if any. |
| `break` | Skip the body unless it holds `%%@take`. A taken break ends the story after its body. |
| `par` | The first message of each branch together, then the second of each, until the longest branch ends. Up to six branches and six simultaneous messages. |

Put a step heading before a `par` block. A step heading inside `par` is an error. You can’t use `%%@take` to select a parallel branch. In automatic playback each round gets one step. Its caption joins the messages, up to 1600 characters.

Steps and states in skipped branches stay out of playback. Step IDs must still be unique across the diagram. Messages after the block continue the last step that played. Relay lists skipped steps in the author notes.

## State diagrams

Start with `stateDiagram-v2` or `stateDiagram`. Each arrow says what can happen next.

```mermaid
stateDiagram-v2
  [*] --> placed
  state "Order placed" as placed
  placed : Waiting for payment
  state check <<choice>>
  placed --> check : card approved
  state Shipping {
    [*] --> packing
    packing --> shipped
  }
  check --> Shipping : in stock
  check --> refunded : sold out
  refunded --> [*]
```

Write a state ID on its own or use it in a link. A single description such as `placed : Order placed` gives the state its name. With two or more descriptions, the ID stays the name and the descriptions form a subtitle, joined with spaces. The first quoted name in `state "Order placed" as placed` takes precedence, and all descriptions then form the subtitle. Use `<br/>` or `\n` for a line break. After a colon, `#` is ordinary text and a semicolon ends the text. Write `#59;` for a literal semicolon.

On the left of a link `[*]` means start, and on the right it means end. Each composite state has its own start and end. Relay calls these marks `start of diagram`, `end of Shipping` and so on. Choose another ID if a state or group would give two things the same name. Write `state check <<choice>>` before the first link that names `check` to show a choice. Use `<<fork>>` to split into parallel paths and `<<join>>` to wait for them. Double square brackets such as `[[join]]` work too. A late declaration leaves the state plain and gives a warning, and so does a mark with a description or states inside it. A diagram needs at least one state. Relay also warns about `state X` without a use of X, floating or empty notes and `scale`. You can leave out `hide empty description`.

Put states inside `state Shipping { … }` to group them. Give a composite state at most one name or description for its heading. Repeating the block adds to it. Once it has regions, everything in it belongs in one of them. A state mentioned in several groups belongs to the last one. Links outside a group leave membership alone. Use `direction LR`, `RL`, `TB` or `BT` to choose a direction. Without one, Relay chooses what fits. A group's own direction applies unless a link crosses its boundary.

Separate things that happen at the same time with `--` inside a composite state. Each region has its own start, end and direction. Here the parcel can be on its way while the invoice is still due.

```mermaid
stateDiagram-v2
  state Shipping {
    [*] --> moving
    moving --> delivered
    --
    [*] --> due
    due --> paid
  }
  note right of due : Pay within 30 days
  classDef waiting fill:#ffe3ad
  class due waiting
```

Attach a note to a state or a composite state. For several lines, leave off the colon, start the text on the next line and finish with `end note`. Relay chooses where the note fits.

Write `classDef`, `class`, `style` and `click` outside the braces, even for states inside them. Use `:::` on a transition at the top level. Colors work on states and composite states. A web link such as `click due href "/billing"` needs an ordinary state. A state can also hold a diagram with `mermaid due["Invoice"] { … }`.

Use `accTitle:` and `accDescr:` for [screen readers](#text-for-screen-readers). Put `%%@relay 1` and any `%%@view`, `%%@summary`, `%%@legend`, `%%@subtitle` and `%%@same` settings after the diagram. A subtitle command replaces the subtitle on a state. Marks and notes have no subtitle.

A state diagram can hold 30 states, 20 marks and notes combined, 60 links and 16 groups up to four levels deep. Both composite states and regions count as groups. Names, subtitles and link text can each have 80 Unicode code points and a note can have 200. A diagram with more than 24 states gives `W_CROWDED`. With a [story](#playing-a-state-diagram) the limits are 24 states, 16 marks and notes combined, 40 links and six groups.

### Playing a state diagram

Add steps to show something moving through its states. Each step says "Now" with the state it has reached, such as "Now: Paid". Write one `%%@send` for each arrow it takes.

```mermaid
stateDiagram-v2
  state check <<choice>>
  [*] --> Placed
  Placed --> Paid : card approved
  Paid --> check
  check --> Shipping : in stock
  check --> Refunded : sold out
  state Shipping {
    [*] --> Packing
    Packing --> Sent
  }
  Shipping --> Delivered

  %%@relay 1
  %%@step place "The order comes in"
  %%@send start -> Placed
  %%@step pay "The card is approved"
  %%@send Placed -> Paid
  %%@step pack "It’s in stock, so it gets packed"
  %%@send Paid -> check
  %%@then
  %%@send check -> Shipping
  %%@step deliver "The parcel leaves and arrives"
  %%@send Packing -> Sent
  %%@then
  %%@send Shipping -> Delivered
```

| Command | Meaning |
| --- | --- |
| `%%@send Placed -> Paid` | Take the arrow from Placed to Paid. It has to point that way: a send never goes back along an arrow. |
| `%%@send Placed -> Paid "card approved"` | Take the arrow with this text. You need it only when several arrows lead from one state to the other. Write the text as the arrow has it, with a space for a line break. It picks the arrow and adds no message. Without it, a send takes the arrow that has no text. |
| `%%@then` | What follows happens next, in the same step. Sends without a `%%@then` between them travel together. |

`%%@step` and `%%@poster` work as in a [flowchart](#story-language). A send in a state diagram takes no `via`, `attention` or `blocked`.

Use the ID of a state, a composite state, a choice, a split or a join. A `[*]` has no ID, so its name comes from where it is:

| Name | The mark |
| --- | --- |
| `start`, `end` | The `[*]` outside all braces |
| `Shipping.start`, `Shipping.end` | The one directly inside `state Shipping { … }` |
| `Active.1.start`, `Active.2.end` | The one in the first or second region of Active, counted from the top |

If one of your states is called `start` or `end`, the bare name means that state. An ID with other characters goes in quotes, as in `"api.v2".start`.

Some things happen by themselves. Entering a composite state runs from its start to the first state, in every region at once. Entering a state inside it directly starts the other regions. A split (`<<fork>>`) goes on to everything after it. Each of these takes 700 ms of its own after your send. Everything else needs a send. A start with several arrows out waits for one, and so does a choice.

An arrow from the composite state, or from a state inside it to one outside, ends everything in it. An arrow to a join outside is different. That region waits at the join, and the rest carries on until the join is left. A join opens when something has come in along every arrow that leads to it. Leaving it ends the composite states that those arrows came from.

The first send of a story can leave from anywhere except a split or a join. Every later one has to leave from where something is at that point. These are errors:

| What you wrote | Code |
| --- | --- |
| A send from a state that nothing is in. The repair lists where something is. | `E_CONFLICT` |
| A send from a join that still waits. The message names what is missing. | `E_CONFLICT` |
| A send from a split, which goes on by itself | `E_CONFLICT` |
| Two sends from one state at the same time, or one that ends a composite state while something else moves inside it or leaves it. Moving to a join at the same time is allowed. | `E_CONFLICT` |
| A step that ends on a choice. Add `%%@then` and the arrow it takes. | `E_CONFLICT` |
| A send where no arrow leads that way, text that no arrow has, or no text when every one of several arrows has some | `E_REFERENCE` |
| An unknown name. A note is never a name you can use. | `E_REFERENCE` |
| `%%@state`, `%%@owner`, `%%@take`, `%%@kind` and `%%@rows`. The error for `%%@state` shows a send to use instead. | `E_UNSUPPORTED` |
| More than 40 steps, or a step with more than four phases of your own, 12 with the ones Relay adds, or 12 sends at the same time | `E_LIMIT` |

## ER diagrams

Start with `erDiagram` to show what a system keeps and how the records fit together. Read the last line here as “One customer places any number of orders.”

```mermaid
erDiagram
  customer["Customer"] {
    int id PK
    string email UK "Where the receipt goes"
  }
  order["Order"] {
    int id PK
    int customer_id FK
    date placed_on
  }
  customer ||..o{ order : places
```

Use a table ID on its own, in a link or before a block of fields. Put an ID with spaces in double quotes, as in `"Order line"`, including in commands and view paths. Quote a word such as `"one"` too when it names a table. The first alias in square brackets gives the table its name. Without one, or with only blanks in it, the ID is the name.

Write the type first and the field name second. Add `PK` for a primary key, `FK` for a foreign key or `UK` for a unique value. Separate several keys with commas. A comment in double quotes goes in the text version. Further blocks for the same table add fields in order. The drawing shows the first ten and counts the rest. The text version lists them all.

Each end of a link says how many records can go with one at the other end. You can write the marks or the words.

| Left end | Right end | In words | What readers see |
| --- | --- | --- | --- |
| `\|\|` | `\|\|` | `one` | one |
| `\|o` | `o\|` | `zero or one` | one or none |
| `}o` | `o{` | `zero or more` | any number |
| `}\|` | `\|{` | `one or more` | at least one |

Use `--` or `to` for a solid line when one record depends on the other for its identity. Use `..`, `.-`, `-.` or `optionally to` for a dashed line when each can exist alone. Write the link text after a colon, or `: ""` to leave it blank. Relay leaves an end written as `u` plain and gives `W_IGNORED`.

Group tables with `subgraph sales["Sales"]` and `end`. Each group needs a distinct ID and at least one table, directly or in a group inside it. A table belongs to the first group that closes around it. After `end`, a link can name the group itself. Use `direction LR`, `RL`, `TB` or `BT` to choose a direction. Otherwise Relay chooses what fits. A group's own direction applies unless a link crosses its boundary.

Use `classDef`, `class`, `style` and `:::` for [colors](#colors-and-the-legend), and `accTitle:` and `accDescr:` for [screen readers](#text-for-screen-readers). A `class` or `style` line needs unquoted IDs. Put `%%@relay 1` and any `%%@view`, `%%@summary`, `%%@subtitle`, `%%@same` and `%%@legend` settings after the diagram. A table or group can open another view. ER diagrams have no steps. Relay gives `E_UNSUPPORTED` for `%%@step`, `%%@send`, `%%@then`, `%%@poster`, `%%@state`, `%%@take`, `%%@owner`, `%%@kind` and `%%@rows`.

An ER diagram can hold 30 tables, 60 links and 16 groups up to four levels deep. Each table can have 40 fields. Names, link text and field types can each have 80 Unicode code points, subtitles 40 and comments 200. From 16 tables Relay gives `W_CROWDED`.

## Class diagrams

Start with `classDiagram` or `classDiagram-v2` to show what each kind of thing knows and what it can do. Read the last line as “A card payment is a kind of payment.”

```mermaid
classDiagram
  class Payment {
    -Money amount
    +refund() Receipt
  }
  class CardPayment["Card payment"] {
    lastFour: String
  }
  CardPayment --|> Payment
```

Write `class Payment` to name a class. A link or a line such as `Payment : +refund() Receipt` also creates it. The last name in square brackets wins. Put an ID with spaces in backticks in the diagram and double quotes in commands and view paths. Write `Box~Item~` for `Box<Item>` and use `Box` as its ID. An annotation such as `<<interface>>` goes under the name. Separate lines add more annotations, joined with commas.

Write a field as `Money amount` or `amount: Money`. A line such as `Payment : Money amount` takes no second colon, so put `amount: Money` inside braces. A field that Relay can't split stays in one piece. Use parentheses for a method and put its return type after them. Start a line with `+` for public, `-` for private, `#` for protected or `~` for package access. End it with `$` for static (underlined) or `*` for abstract (italic). Fields come first, then methods. The drawing shows up to ten rows, saving room for at least three methods if there are that many. The text version lists every row.

| Link | Read it as |
| --- | --- |
| `A --\|> B` | A is a kind of B |
| `A ..\|> B` | A acts as B |
| `A --* B` | A is part of B |
| `A --o B` | A belongs to B |
| `A --> B` | A knows about B |
| `A ..> B` | A uses B |
| `A -- B` | A is linked to B |
| `A .. B` | A is related to B |

Read toward the mark, so `B <|-- A` also means “A is a kind of B.” A diamond means the same on a dashed line. With marks at both ends Relay adds no words. Write your own words after a colon to read from the first class, as in `Customer "1" --> "0..*" Order : places`. In quotes, `1` means one, `0..1` one or none, `*` or `0..*` any number and `1..*` at least one. Other counts stay as written.

Group classes inside `namespace Shop.Orders { … }` to put Orders inside Shop. You can also nest namespaces or reopen one. Each class belongs to the last namespace that contains it. Leave no group empty. Write links after the closing brace. Use `direction LR`, `RL`, `TB` or `BT` to choose a direction or let Relay choose what fits.

Write `note for Payment "Keep the receipt"` to attach a note, or `note "Keep the receipt"` to let it stand alone. Use `\n` in notes and labels for a new line. Each `Payment --() Receipt` puts a small round part called Receipt at the end of its own link, even if another link uses that name. A mark at the other end still applies. For example, `Receipt ()--|> Document` says “Receipt is a kind of Document.” A link with `()` at both ends has two round parts. Include at least one class in the diagram.

Use `classDef`, `cssClass "A,B" hot`, `:::` and `style` for [colors](#colors-and-the-legend). Use `link Payment "/guide"` or `click Payment href "/guide"` for a web link. Relay warns about callbacks and leaves them out. Use `accTitle:` and `accDescr:` for [screen readers](#text-for-screen-readers).

A class or namespace can open another view. Put `%%@relay 1` and any `%%@view`, `%%@summary`, `%%@subtitle`, `%%@same` and `%%@legend` settings after the diagram. Class diagrams have no steps.

A diagram can hold 30 classes, 60 links, 16 namespaces up to four levels deep and 20 notes and round ends combined. Each class can have 40 fields and methods combined. Names, types and link text can each have 80 Unicode code points, subtitles and counts 40 and notes 200. From 16 classes Relay gives `W_CROWDED`.

## Gantt charts

Start a [plan](Examples/plan.md) with `gantt`. A task has a name up to the first colon, then tags, an optional ID, a start and an end.

```mermaid
gantt
  title Checkout rebuild
  excludes weekends
  %%@relay 1
  %%@view plan
  section Payments
  Retry failed charges :done, retries, 2027-01-04, 5d
  Move to the new provider :active, crit, move, after retries, 10d
  %%@subtitle move "Anna's team"
  Switch the old one off :milestone, old, after move, 0d
```

One field after the tags gives the end. The task starts when the preceding task ends, even across sections. The first task needs a start. Two fields give the start and end. With three, the first is a unique ID. Give a task an ID to name it in a command or open a diagram inside it. An ID can't have an entity code such as `#35;`. Keep comments on their own lines so they stay out of the end field.

| Form | Meaning |
| --- | --- |
| `section Payments` | Group the tasks that follow. Tasks before the first section stand alone. Empty sections disappear. Repeating a name starts a new section. |
| `done`, `active`, `crit` | Finished, under way, critical. Separate tags with commas. With both `done` and `active`, the task is under way. |
| `milestone`, `vert` | A key date halfway through a task, or a named line at the start. A line can set a date for another task. Only tasks can hold diagrams. |
| `<br>` | A line break in a task name and a space in a section or marker name. |
| `after a b`, `until a b` | Start when both tasks have finished, or end when the first starts. They can come later in the file. The text version lists what each task waits for. |
| `click move href "/payments"` | A [web link](#web-links) on the task. Relay warns about callbacks and leaves them out. |
| `accTitle:`, `accDescr:` | [Text for screen readers](#text-for-screen-readers). |

### Dates in a plan

Dates follow `dateFormat`, by default `YYYY-MM-DD`. The last format applies to the whole plan. Dates must match it exactly. Use `YYYY YY MMMM MMM MM M Do DD D` for dates, `HH H hh h mm m ss s SSS A a` for times and `Z ZZ` for offsets. Put literal words in square brackets. Include at least one date or time token outside the brackets. Use `x` for milliseconds since 1 January 1970 UTC or `X` for seconds. Relay calculates in UTC. A missing year means 2000 and gives one `W_DATE` warning. Times alone use a single day without a warning. Relay leaves the missing year or date out of the drawing.

An end can be a date or a length such as `5d`, `2w`, `1M`, `1y`, `48h`, `30m`, `10s` or `100ms`. A written end date is the first day after the task unless the chart says `inclusiveEndDates`. Without times in the format, Relay rounds to the nearest day after scheduling all tasks.

Use `excludes weekends`, weekday names or dates to skip days. The weekend is Saturday and Sunday unless `weekend friday` moves it to Friday and Saturday. Use `includes` with dates only. For example, `includes 2027-03-06` makes that Saturday a working day even with `excludes weekends`. Relay ignores `includes saturday` and warns about it. A task that ends just before days off can leave the next task waiting until work resumes. In the example, Retry finishes on Friday 8 January and Move starts on Monday 11 January.

Weeks start on Monday unless `weekday` names another day. Dates appear at the top, with or without `topAxis`. Relay chooses spacing and labels to fit, and warns about `axisFormat` and `tickInterval`. Use `todayMarker off` to hide today's line. Relay warns about styles on that line and unrecognized entries in `excludes` or `includes`.

### Commands in a plan

Commands can name a later task. Put `%%@relay 1` first among the commands.

| Command | Meaning |
| --- | --- |
| `%%@view plan` | Give the plan a path immediately after the marker. A quoted title here wins, then the chart's `title`, then the front matter title, then “Plan”. A plan inside a part takes the part's name. |
| `%%@summary "What changes"` | Describe the plan in up to 300 characters. |
| `%%@subtitle move "Anna's team"` | Add up to 40 characters under the task name. Quote an ID such as `"move.v2"`. |
| `%%@changes move shop.payments shop.bank` | Say which parts of one system the task changes. |
| `%%@legend` | Requires a named color. Gantt charts have none. |
| `%%@step`, `%%@send`, `%%@then`, `%%@poster`, `%%@state` | A plan has no steps. |
| `%%@kind`, `%%@rows`, `%%@owner`, `%%@take`, `%%@same` | Unavailable in a plan. |

A plan can cover 100 years and hold 60 tasks, 12 sections, 100 links from `after` and 8 markers. Each task, section or marker name can have 80 Unicode code points. The `dateFormat` limit is 100 Unicode code points.

### What a task changes

Give the plan a name with `%%@view plan`. A plan inside a part already has a path. Name the system with
`%%@view shop "Online shop"` in the same document, before or after the plan. Write one `%%@changes` line
per task, with its ID and one to six different paths. Other diagram types give `E_UNSUPPORTED`.

Use `shop` for the whole system, `shop.payments` for a part or group, or `shop.payments.retries` for a
part further in. Quote an ID containing a dot, as in `shop."api.v2"`. A borrowed part needs its original
path. A part can hold a plan and still be a target. A task, a whole plan, a note, a mark or a state region
can't be a target. Relay opens the nearest diagram containing all the parts and names each part there once.

The system also says what is planned for it, with a link back to the task. For `shop.payments`, the diagram
inside Payments gets "Planned: Move to the new card provider, 11 to 22 January" under its drawing. A part
without a diagram inside is named where it's drawn: "Planned for Card provider: …". A task tagged `active`
says "Under way", and one tagged `done` isn't listed. Today's date changes neither. A diagram names its first
three tasks by date, then counts the others for each plan. Its text version lists the ones it only counts.

A missing path or malformed ID gives `E_SYNTAX`, a seventh path gives `E_LIMIT`, and a repeated path or
second line for the same task gives `E_CONFLICT`. An unknown task gives `E_REFERENCE`. For a task without
an ID, write its name in quotes, as in `%%@changes "Cut the build time" shop.orders`. The error suggests
a replacement task line with an ID. Use that ID in the command.

Once Relay has read the document, a missing plan name, missing or broken diagram, or invalid target gives
`E_REFERENCE`. Two diagrams with the requested name, another diagram with the plan's own name, or paths to
different systems give `E_CONFLICT`.
The same conflict applies if the task already opens a diagram or has a `click` address. In a preview these
errors leave the plan visible without the affected link. A strict build stops.

## Charts Mermaid draws

Relay has Mermaid draw pie charts, XY charts, mindmaps, timelines and Git graphs, then puts the drawing in Relay's colors. Mermaid's pages have the full syntax: [pie](https://mermaid.js.org/syntax/pie.html), [XY chart](https://mermaid.js.org/syntax/xyChart.html), [mindmap](https://mermaid.js.org/syntax/mindmap.html), [timeline](https://mermaid.js.org/syntax/timeline.html) and [Git graph](https://mermaid.js.org/syntax/gitgraph.html). This section has what Relay adds, changes or leaves out. [DESIGN.md](DESIGN.md#charts-mermaid-draws) says how they look.

A chart can sit inside a part of any other type, which then says “Pie chart”, “Chart”, “Mindmap”, “Timeline” or “Git graph”. Nothing opens inside one, and none of them has steps.

### Pie charts

```mermaid
pie showData
  title Why parcels are late
  "Bad weather" : 42
  "Wrong address" : 30
  "Nobody home" : 28
```

Write each slice as a name in quotes, a colon and a number of 0 or more. The numbers don't have to add up to 100. `showData` puts each value after its name in the legend. A slice under 1% has no wedge, but it's in the legend and the table. When a name repeats, Relay draws the first one and warns.

### XY charts

```mermaid
xychart
  title "Orders a day"
  x-axis "Month" [Jan, Feb, Mar]
  y-axis "Orders" 0 --> 200
  bar "Shipped" [120, 150, 180]
  line "Goal" [130, 140, 150 "new goal"]
```

Start with `xychart` or `xychart-beta`. Add `horizontal` after it to lay the bars on their side. Put the axes above the bars and lines, because Mermaid places a series before it knows an axis below it. The x axis takes names or a range such as `0 --> 24`. Spread over a range, three values are at its start, middle and end. Give each name one value. Text in quotes after a value labels that point.

- Without a range on the y axis, a chart with bars starts at zero, because people compare the length of bars. A chart with only lines starts where its values do.
- If a value is outside the range you wrote, Relay makes the axis longer and warns.
- Two or more bar series stand side by side, without values in the bars. Mermaid draws them on top of each other.
- Names that don't fit side by side are turned.
- With two or more series, Relay draws a legend under the chart. A series without a name takes the title of the y axis if it's the only one. Otherwise it's called “Bars 1” or “Line 1”.

### Mindmaps

```mermaid
mindmap
  Online shop
    Orders
      Refunds
    Delivery
      Courier
```

The first topic is the middle one. Indent every other topic under its parent. Brackets give a topic another shape, as in `((Shop))`. A mindmap has no line for a title or a screen reader, because Mermaid reads `title Hello` and `accTitle: Hello` as topics. Its title comes from the [front matter](#front-matter-and-directives), `%%@view` or the part it's in.

### Timelines

```mermaid
timeline
  title How the shop grew
  section One city
    2025 : First order : First van
  section Whole country
    2027 : Second warehouse
```

Write a period, then its events, each after a colon. A line that starts with a colon adds events to the period above it. `section` groups the periods below it. Time runs across a wide page. Write `timeline TD` to run it down.

### Git graphs

```mermaid
gitGraph
  commit id: "Checkout"
  branch refunds
  commit id: "Refund form"
  checkout main
  commit id: "Faster search" tag: "v1.1"
  merge refunds tag: "v1.2"
```

`commit`, `branch`, `checkout` or `switch`, `merge` and `cherry-pick` work as in Mermaid. Write `gitGraph TB:` or `gitGraph BT:` to run it down or up. A commit shows the ID you gave it, else its message (`msg: "…"`), else nothing. Mermaid would make up an ID there. A copy made with `cherry-pick` gets the tag “Copy of …” unless you give it one. When an ID repeats, Relay draws the last commit that has it and warns.

### Commands on a chart

A chart takes three commands, on any line after the one with its type: `%%@relay 1`, then an optional `%%@view` and `%%@summary`. In a `%%@view` with one segment the title is optional.

| What you wrote | Code |
| --- | --- |
| `%%@step`, `%%@send`, `%%@then`, `%%@poster` or `%%@state`: “Nothing happens in this diagram, so it has no steps.” | `E_UNSUPPORTED` |
| Any other command | `E_UNSUPPORTED` |
| A command above the line with the type | `E_SYNTAX` |
| A view path that goes on past a chart, or a `%%@same` or `%%@changes` that ends inside one | `E_REFERENCE` |

A `title` line wins over the one in the front matter. Inside a part, the way there and back uses the part's name, and the chart keeps its own title above its words. Use `accTitle:` and `accDescr:` for [screen readers](#text-for-screen-readers) in every type but a mindmap.

### Settings and colors of a chart

Relay takes the settings below from `config` in the front matter and from `%%{init: …}%%`. The last one wins. It ignores all others, `theme` and `look` included, and names them in one `W_IGNORED`.

| Type | Settings |
| --- | --- |
| `pie` | `textPosition` from 0 to 1, `donutHole` from 0 to 0.9, `highlightSlice` with the name of a slice, `legendPosition` as `top`, `bottom`, `left`, `right` or `center` |
| `xyChart` | `showDataLabel` and `showDataLabelOutsideBar` as `true` or `false`, `chartOrientation` as `vertical` or `horizontal`, `width` and `height` from 200 to 2000 |
| `mindmap` | `colorBy` as `branch` or `depth`, `maxNodeWidth` from 120 to 400 |
| `timeline` | `disableMulticolor` as `true` or `false` |
| `gitGraph` | `showBranches`, `showCommitLabel`, `rotateCommitLabel` and `parallelCommits` as `true` or `false`, `mainBranchName`, `mainBranchOrder` from 0 to 100 |

On a phone Relay arranges the chart itself, so a setting for its size, direction or legend can give way there without a warning.

Colors go in `themeVariables`:

| Type | Colors | Sizes |
| --- | --- | --- |
| Pie | `pie1` to `pie12`, `pieStrokeColor`, `pieOuterStrokeColor`, `pieLegendTextColor` | `pieStrokeWidth` and `pieOuterStrokeWidth`, 0 to 12 |
| XY chart, inside `xyChart` | `plotColorPalette`, with a color for each series in the order you wrote them, and `xAxisTitleColor`, `xAxisLabelColor`, `xAxisLineColor`, `xAxisTickColor` and the same four for `yAxis` | None |
| Mindmap | `git0` and `gitBranchLabel0` for the middle topic and its text, `cScale1` to `cScale11` for the branches and `cScaleLabel1` to `cScaleLabel11` for their text | None |
| Timeline | `cScale0` to `cScale11`, `cScaleLabel0` to `cScaleLabel11`, `lineColor` | None |
| Git graph | `git0` to `git7`, `gitBranchLabel0` to `gitBranchLabel7`, `commitLabelColor`, `commitLabelBackground`, `tagLabelColor`, `tagLabelBackground`, `tagLabelBorder` | `commitLabelFontSize` and `tagLabelFontSize`, 12 to 24 |

This front matter lays the bars of an XY chart on their side and makes the first series pink:

```yaml
---
config:
  xyChart:
    chartOrientation: horizontal
  themeVariables:
    xyChart:
      plotColorPalette: "#f4a6a0"
---
```

The colors take the same values as [everywhere else](#colors-and-the-legend). A line or a text that would be hard to see gets a readable color, with `W_CONTRAST`. A bar, a topic or a period keeps the color you gave it, and the text on it changes if it has to. A pie has one text color for all its slices, so there the slice changes. No color can carry both Relay's dark text on a light page and its light text on a dark one, so expect that warning for one of the two modes.

Names in a Git graph are plain text. In the other four they can have Mermaid's Markdown, `<br>` and tags for bold and the like. A link keeps only its words. Icons, math and other HTML show as they are written. Each of these gives `W_IGNORED`.

### The text version of a chart

A pie or an XY chart has “See the numbers” under it, which opens a table. A mindmap, a timeline and a Git graph have “See it as a list”. Both work without scripts.

### Limits and mistakes in a chart

A pie can have 24 slices. An XY chart can have 8 series, with 60 values each, and 60 names on an axis. A mindmap can have 60 topics. A timeline can have 20 sections, 40 periods and 120 events. A Git graph can have 100 commits and 12 branches. Every name can have 80 Unicode code points. More is `E_LIMIT`.

| What's wrong | Code | What Relay says |
| --- | --- | --- |
| Nothing to draw | `E_UNSUPPORTED` | “This pie chart has no slices.”, and the same for a mindmap without topics, a timeline without periods and a Git graph without commits |
| Only zeros in a pie | `E_UNSUPPORTED` | “Every slice of this pie chart is 0.” |
| A negative slice | `E_SYNTAX` | “A slice can’t be less than 0.” |
| An XY chart without bars or lines | `E_SYNTAX` | “This chart has nothing to draw.” |
| An axis without a length | `E_SYNTAX` | “This axis starts and ends at 5.” |
| A second topic that isn't indented | `E_SYNTAX` | “A mindmap has one topic in the middle, and “Delivery” is a second one.” |
| An unknown branch or commit | `E_REFERENCE` | Mermaid's own sentence |
| More or fewer values than names | `W_IGNORED` | ““Goal” has 5 values for 6 names.” |
| A series above its axis | `W_IGNORED` | “Mermaid places “Goal” before it reads this axis.” |
| A drawing that fails | `E_LAYOUT` | “Relay couldn’t draw this pie chart.” |
| Its code didn't load | `E_RUNTIME` | “The code that draws charts didn’t load.” |

## Story language

Each line begins with `%%@` immediately followed by the command. Arguments are separated by spaces or tabs. Text goes in double quotes with `\"` and `\\` as the only escapes, on one line, without HTML, entity codes or Markdown marks. A simple graph needs no commands. In a flowchart with commands, `%%@relay 1` appears once after the graph and before any other command. Graph statements cannot resume. Ordinary comments and blank lines remain legal.

| Command in source order | Meaning |
| --- | --- |
| `%%@relay 1` | Opt in to version 1. A flowchart with only the marker renders statically. A sequence plays by message. Unknown or missing versions fail. |
| `%%@view shop "Shop"` or `%%@view shop.orders` | Optional, once immediately after the marker. See [view declarations](#view-declarations). |
| `%%@summary "One sentence"` | Optional plain-language overview, at most once. Always include a generated text inventory of relations as well. |
| `%%@legend broken "Down right now"` | Explain a [class or sequence color](#colors-and-the-legend) once, in up to 60 characters. |
| `%%@kind id worker` | Optional kind for a rectangular, rounded, stacked or bare node, once per node. Choose `service`, `client`, `worker`, `queue`, `host`, `gateway` or `external`. A kind controls design, never scheduling. |
| `%%@subtitle id "Short context"` | A subtitle on a part, such as a command, role or deployment region. Marks have no subtitle. |
| `%%@rows id a b c` | Add an ordered status summary to a rectangular, rounded or stacked node. Name one to six distinct direct neighbors of any kind, once per summary node. Each row mirrors the neighbor’s name and current state. The list is explicit so a large graph can highlight just the relevant peers. |
| `%%@same id shop.stripe` | The part `id` here is the part at that path in an earlier view, once per node. Works on a node of any shape. See [borrowed parts](#view-declarations). |
| `%%@poster stepId` | Optional, once. Choose a named step's settled outcome for the initial still. Flowcharts default to the first step and sequences to the whole drawing. A poster without a matching step is an error. |
| `%%@step id "Caption"` | Start a step. The next step or end of input closes it. Step IDs are separate from part IDs, and [stricter](#ids). A caption alone is a valid reading pause. |
| `%%@step id "Caption" for 4000ms` | Optional total step duration in whole milliseconds, 1500 through 15000 inclusive. Default 3200 ms. |
| `%%@send a -> b` | In a flowchart. A [state diagram](#playing-a-state-diagram) has its own sends. Write the sender first. Either end can be a group. A link to a member does not count as a link to its group. Take the first link declared from a to b. If links exist only the other way, travel back along the first of those. Require a link between the two. |
| `%%@send a -> b via e1 "Question"` | Use the link whose author named it `e1`, in either direction. A label and a tone can follow. |
| `%%@send a -> b "Question" attention` | An optional label names this transfer. An optional tone after a label can be `attention` or `blocked`. Attention marks a delivered request requiring notice. Blocked means an unsuccessful attempt at the receiving end. Neither changes a node by itself. |
| `%%@then` | Start the next group of simultaneous actions in this same step. Keep the caption and one index entry. |
| `%%@owner resource caller` | Show who holds any connected resource. Requires an unowned node and a link in either direction. `%%@owner resource -` releases an existing hold. Ownership is independent of work status. |
| `%%@state id waiting "No host free"` | Set state and optional detail. Choose `idle`, `running`, `waiting`, `done` or `failed`. Omitting detail clears the previous detail. |

### Reading order and validation

Metadata (view, summary, kinds, subtitles, rows, borrowed parts and poster) precedes all steps. Commands after a step heading belong to that step until the next heading or end of source. A flowchart step has one to four phases separated by `%%@then`. A single phase may be a caption-only pause. In a multi-phase flowchart step every phase must send at least one message. A sequence can start a step with an extra phase for states that take effect immediately. Reject empty, leading, trailing or consecutive separators. A state diagram has [rules of its own](#playing-a-state-diagram) for sends.

All sends in a phase start together. Allow one traversal per physical link, one state write and one independent owner write per node per phase. Reject duplicate writes even if equal. Each declared link counts by itself, so two links between the same parts can each carry a send in one phase. Use the declared direction first, including for owner-to-resource routes. Releasing a hold clears only the owner. To transfer ownership, release and acquire in order. Only nodes targeted by owner commands display a free or held indicator. A blocked attempt can coexist with a state change, such as a caller entering Waiting, but cannot grant the attempted resource to that caller in the same phase.

Resolve all references, including the poster, before playback. Unknown IDs never create nodes. Validate ownership against the preceding phase and reject holding oneself. Rows display only a neighbor's name and state, never its own rows. Row order does not reorder the graph. The renderer derives rows and owner labels on every snapshot, including after renames.

## Time and state

1. Initialize each node to idle, no detail and no owner. Show a status row only on nodes with authored state writes or referenced by a summary. Subtitles stay constant.
2. At step entry change the caption and clear prior step cues. Start the first phase. Each sending phase lasts 700 ms. Hold its incoming snapshot through travel, then apply its state and ownership writes atomically. The next phase starts at that instant. A single phase without a send settles immediately.
3. The step settles on its last arrival. Automatic steps last 1800 ms. For written steps the default duration is the greater of 3200 ms and total travel plus 1500 ms. An explicit duration includes travel and must leave at least 800 ms to read the outcome. Reject shorter values with the computed minimum. Each phase begins as the preceding one ends.
4. Keep completed direction and result cues through step end. On a repeated link the latest traversal takes over its mark. Preserve all transfers in order in the step description, including intermediate state changes. A named step plays from its start through its last arrival and pauses there. Its final result and ordered description match direct inspection, poster rendering and reduced-motion selection, which skip travel.
5. Intervals include their start and exclude their end. At the exact end of the story keep the final outcome. No earlier playback is required. The optional loop hold belongs to the player.

For the checkout example, `waiting` begins at 3200 ms. At 3899 ms the API is running. At 3900 ms the store is running and the API is waiting. At 6400 ms the packet heads back to the API. At 7100 ms both read Done. Playback ends at 9600 ms. Inserting `retry` moves the final step's start to 10400 ms.

## Selecting Markdown blocks

The default transform claims `mermaid` blocks with a standalone `%%@relay` command, including malformed versions so authors see the error. Before passing through any unmarked `mermaid` block, check for a standalone known Relay command such as `%%@view`, `%%@step` or `%%@send`. If present, return `E_SYNTAX` at the first such line with the suggested marker, even if the marker was misspelled. Match exact command names followed by whitespace or end of line. Ordinary prose comments and unknown comment prefixes alone remain untouched. This check precedes both selection modes. A site can also opt into plain `graph`, `flowchart`, `sequenceDiagram`, `stateDiagram`, `stateDiagram-v2`, `erDiagram`, `classDiagram`, `classDiagram-v2`, `gantt`, `pie`, `xychart`, `xychart-beta`, `mindmap`, `timeline` and `gitGraph` blocks in `mermaid` fences with `plain: true`. In that mode, leave an unmarked diagram with unsupported syntax or one over a limit with the existing renderer and issue a positioned warning. Fail malformed selected source. A marked diagram always fails on unsupported syntax. Never send a marked story to another renderer as error recovery. Run the transform before the site's ordinary Mermaid renderer. The direct JS compiler always treats its input as selected.

For example, consider a flowchart with animation settings on a link. In marker-only mode, leave the block alone if it has no marker. In plain opt-in mode warn and pass it to the ordinary renderer, or keep escaped source when none is installed. In a marked block or direct compile return `E_UNSUPPORTED`. A missing endpoint (`a -->`) is malformed and fails when selected. A marked diagram or direct compile over a limit fails with `E_LIMIT`. A recognized orphan command always takes precedence. Other diagram types without a marker pass through without a message.

### Selection by host

Keep one source format. The standalone reader, Playground document view and dedicated Relay editor preview opt into plain diagrams of every type on this page. Remark builds use marker-only by default. The [VS Code side preview](Apps.md#3-work-in-vs-code) uses the standalone reader policy. Relay leaves the standard preview to its existing handlers. A reader without a Mermaid handler preserves unrelated diagrams as escaped code. A host with a handler passes them through once. Interactive previews isolate a selected error to its block. A site build fails on that error.

Only a real fenced Markdown code block with `mermaid` as its first info word qualifies. Use the host parser’s positions for backtick and tilde fences, nested lists and quotes. Ignore inline code, indented samples and apparent fences nested inside longer literal examples. In an interactive draft, flag an unclosed selected fence at its opening line and preserve the source through end of input. A build rejects that selected fence. Do not invent a closing delimiter.

Only Playground accepts a bare graph as a paste shortcut. Source beginning with a graph header can be tried as a complete graph. On ambiguous input keep the original text and offer a document view. A document's ordinary prose must never be replaced on a guess. [Apps](Apps.md) defines copy and export behavior.

## In other Mermaid viewers

Mermaid treats `%%@` lines as comments, so a viewer with Mermaid 13 shows the graph without the story. An older viewer can refuse syntax newer than it is. Taking the comments out left the graph unchanged in Mermaid 11.16.1 and 12.4.1 for the first example here, the [reference stories](Scenarios.md), the [mixed document](Examples/relay-walkthrough.md), the [shop](Examples/shop.md) and the [platform](Examples/platform.md). That covers the graph, not how each viewer looks. Test the actual host before announcing support for it.

## Diagnostics and limits

Return a stable code, a one-based source range, a short message and a repair. For example, changing `jobs` to `store` in the example graph alone should flag `jobs` in the first affected send with “Unknown node ‘jobs’. Use ‘store’ or declare ‘jobs’ in the graph.” Offer a specific replacement only when unambiguous. Otherwise list the available IDs. Reference the original declaration in duplicate errors.

| Condition | Code | Recovery |
| --- | --- | --- |
| Missing, non-string or blank source, invalid option types | `E_INPUT` | Provide a graph string and valid options. |
| Broken label, malformed command, unexpected order or missing marker | `E_SYNTAX` | Show the expected form at the offending token. |
| Valid Mermaid that Relay doesn't draw, or an unsupported version, kind, tone or state | `E_UNSUPPORTED` | Name the supported values or suggest leaving the block with Mermaid. |
| Missing node, group named where a part is required, missing link, unknown link after `via`, unknown poster or nonadjacent row | `E_REFERENCE` | Point to the matching graph statement or step if one exists. |
| Duplicate ID, conflicting actions or invalid ownership transition | `E_CONFLICT` | Show both lines. Split concurrent writes into steps. |
| Limit exceeded | `E_LIMIT` | Identify the limit and recommend splitting the explanation. |
| Unreadable layout after documented fallbacks, or a chart Mermaid couldn't draw | `E_LAYOUT` | Identify competing labels or paths and suggest a shorter label or smaller graph. |
| The code that draws a chart didn't load | `E_RUNTIME` | Reload the page, or install Relay again. |

A warning leaves the drawing in place:

| Condition | Code |
| --- | --- |
| An ignored style, callback, front matter, directive, title, a second group label or repeated group membership that Relay leaves out | `W_IGNORED` |
| A sideways drawing that had to turn, or one wider than its column | `W_FOLD`, `W_WIDE` |
| A borrowed part, or an outside neighbor, with a label that differs from the original's | `W_SAME`, `W_BOUNDARY` |
| A team's colors that are hard to read, or set for one mode only | `W_CONTRAST`, `W_COLORS` |

Each block can hold 32 KiB of UTF-8. A flowchart can have 60 nodes, 100 links and 16 groups up to four levels deep. With a story it can have 24 nodes, 40 links, six groups, 40 steps and six simultaneous sends per phase. Above 24 nodes a warning, `W_CROWDED`, suggests moving some of them inside another part. Every view has these limits to itself. A sequence can have 12 participants and 60 messages, with up to 80 Unicode code points per participant name or message. Allow 80 Unicode code points per node name, group title, view title or link text, 40 per subtitle (80 in a state diagram), transfer label or status detail, 140 per written caption and 300 per summary. Each pair that `&` makes counts as a link. Reject empty groups and graphs without nodes. These are bounds on work. Legibility still depends on the layout checks.

## View declarations

Use these declarations to connect [nested diagrams](specs/2026-12-14-nested-diagrams.md) in one Markdown document. A standalone diagram needs no view declaration.

Use one metadata line immediately after the marker in each participating fence. See the complete [shop document](Examples/shop.md).

| Declaration | How it resolves |
| --- | --- |
| `%%@view shop "Shop"` | Begin a set of views with root ID `shop` and required display title. |
| `%%@view shop.payments` | The interior of node or named group `payments` in Shop. Inherit its title. |
| `%%@view shop.payments.retry` | Inside Payments, resolve `retry` against that diagram's local IDs. |

Use existing ID and title rules for each segment and root title. One segment requires a title except in a Gantt chart or a [chart Mermaid draws](#charts-mermaid-draws). Longer paths take no title. Dots separate segments. An ID with a dot of its own goes in quotes, as in `shop."api.v2"`. Views are metadata, independent of steps. Include `view` in missing-marker detection. A single-block compiler can parse a declaration and render the local diagram. Connecting views requires document context.

A root starts a run of sibling fences under one Markdown parent. Allow blank lines. End the run at another root, a block without a view declaration, prose or a change of Markdown parent. Never gather diagrams across an article by matching names. A child needs an earlier parent in that run. Show children in source order. The same root ID may be used in a separate run. Every path extends its parent by exactly one component, making containment acyclic even when the underlying graph has cycles. A group header can own a view while its members still have their own local identities. Ordinary `subgraph` syntax keeps its existing meaning.

**Outside connections.** A plan never shares parts with another view, even another plan. For other diagrams, two views share neighbors when they have the same diagram type or when one is a flowchart and the other a sequence. Between other types, use `%%@same` to share a part. In a child that shares neighbors, reusing the ID of a direct neighbor of the opened node identifies that neighbor at the boundary. For a group, take the union of neighbors outside its membership. Only draw neighbors present in the child source. All other IDs are local. Use a different ID for an unrelated part. For example, `db` in the Orders interior means the store connected to Orders in the parent. Write `localDb[(Orders)]` for a new internal store with the same name. In a flowchart, declare each node explicitly at most once within a block and use bare IDs for later references. Ignore labels for identity. A copy without a label of its own takes the name of its original. Never copy an edge, status or clock across views. A boundary part can connect again in the next interior. Exclude it from the interior count and from child destinations. Report `E_REFERENCE` on a view targeting a boundary. Qualify ambiguous visible names with role or group in the text equivalent.

**Borrowed parts.** A part that isn't a neighbor of the opened node can still live in an earlier view. `%%@same stripe shop.stripe` says that `stripe` in this view is the `stripe` drawn in `shop`. The path is the path of an earlier view in the same run, a dot and a part ID, and it must lead to the view where the part is local. The local ID may differ from the original's. A borrowed part is drawn like a boundary part, is excluded from the interior count and can't hold a view. IDs that merely match stay separate parts. The command changes nothing in the graph, so an ordinary Mermaid viewer shows the same drawing.

Report `E_REFERENCE` at the path when there is no earlier view, as in a root view, a standalone diagram or a single-block compile. Report it too when the view is missing, later or unavailable, when the part is missing or is a group, and when the part is itself a boundary or borrowed part, naming the path of the original. Report `E_CONFLICT` for the command on a direct neighbor, which already is that part, for the part this view opens, and for a part the view already draws under another ID. Warn with `W_SAME` when an explicit label differs from the original's. The first of these errors makes the view unavailable. If a draft publishes without the view that holds the original, the part is still borrowed, and its path names a view that isn't there.

The [platform fixture](Examples/platform.md) has 23 parts in the root, six inside Orders plus four boundary neighbors, and four inside Payment client plus two boundary neighbors. Use it to test a service and store both called Orders, including label changes. The [shop journey](Examples/shop.md) separately tests playback and sibling jumps.

Report `E_SYNTAX` for a malformed path or misplaced declaration, `E_REFERENCE` at the first unresolved segment, and `E_CONFLICT` at a duplicate destination with both source locations. Suggest placing a detached child immediately after its parent or correcting the relevant ID. A valid root with no children renders alone. Apply the existing per-block and document limits before layout. Resolve paths locally, never as URLs, file names or executable actions.

In a live document, retain an unambiguous child declaration and its span even if its graph body fails. Mark that branch unavailable, link dependent errors to the failed parent and keep later valid siblings. A missing or ambiguous declaration cannot establish a new relationship. Never attach through intervening prose or a new root. A strict build reports the original error. Separate runs with the same root ID always get independent indexes.
