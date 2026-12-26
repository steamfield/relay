# Plan: Sequence diagrams

**Status:** done, merged to `main` 23 December 2026, in the lanes of [sequence diagrams and flowcharts](mermaid-sequence-flowcharts.md). Decisions are in [RFC 032](../../RFCs/032-mermaid.md). Needs [phase 1 of the flowchart plan](mermaid-flowcharts.md#phase-1-parsers-and-link-ids) with [the pieces every type uses](mermaid-flowcharts.md#phase-2-pieces-every-type-uses), and [color roles](theming.md#phase-1-color-roles-and-host-colors).

## What someone gets

A person pastes a `sequenceDiagram` and gets a drawing in Relay's style that someone who isn't an engineer can read. With one added line, `%%@relay 1`, they press Play and each message travels in order. In a system map, they open Payments and find the conversation between the shop and the bank.

It has to meet the goals the flowcharts met:

| Goal | For a sequence diagram |
| --- | --- |
| Looks finished with no styling | Participants use Relay's part drawings: stores, queues, people, outside systems |
| Steps play | One line, `%%@relay 1`, is enough, because the source is already in order |
| Reads on a phone | Fits 328 px with up to five participants, with no sideways scrolling and no text under 12 px. None of the 90 sequences we checked in Mermaid's docs and basic test cases has more than five |
| Parts open | A participant can have a diagram inside, and a sequence can be inside a part |
| Works without scripts or motion | The still shows every message, and the text below lists them in order |
| Tells the author what's wrong | Same errors, warnings, sheet and rename |

## How it's written

Ordinary Mermaid, plus the commands people know from flowcharts:

````markdown
```mermaid
flowchart LR
  checkout[Checkout] --> payments[Payments] --> bank[Card provider]

  %%@relay 1
  %%@view shop "Shop"
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view shop.payments
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider

  %%@step charge "Payments asks the bank to charge the card"
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  %%@state payments waiting "For the bank's answer"

  %%@step answer "The bank approves, and checkout can finish"
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
    %%@state payments done
  else Declined
    bank-->>payments: Declined
  end
```
````

Any Mermaid viewer draws both of these as normal diagrams.

### Commands sit between the messages

In a flowchart, commands follow the graph. In a sequence, the order of the lines is the story, so a command goes where it happens. `%%@relay 1` is the first command, then `%%@view` and the other settings, all before the first message. Participant declarations can come before, between or after the settings.

| Command | In a sequence |
| --- | --- |
| `%%@step id "Caption"` | Starts a step. The messages up to the next `%%@step` belong to it |
| `%%@state id waiting "Why"` | Takes effect when the message above it arrives. Before a step's first message, it takes effect as the step starts |
| `%%@take` | Plays this branch of an `alt`, `opt`, `critical` or `break`. See below |
| `%%@poster`, `%%@summary`, `%%@kind`, `%%@subtitle`, `%%@same` | As in a flowchart |
| `%%@send`, `%%@then` | An error that says the message lines already do this |
| `%%@owner`, `%%@rows` | Not supported in a sequence yet. An error that says so |

### Playing without steps

With `%%@relay 1` and no `%%@step`, each message is a step and its caption is "Checkout to Payments: Pay for order". These steps last 1.8 seconds, where an authored step lasts at least 3.2, because there's less to read. Their IDs are `message-1`, `message-2` and so on.

Each authored step has a button with its name. Up to 60 of those would bury a phone, and "Message 14" tells nobody anything. So automatic steps get the slider, Back and Next, and a count, "14 of 60", with the caption above.

A sequence with no `%%@relay` line is a still, like a plain flowchart.

### Branches

A story shows one thing that happened. Playing "Approved" and then "Declined" would tell a false one.

| Block | What plays |
| --- | --- |
| `alt` | The first branch, or the one holding `%%@take` |
| `opt`, `loop`, `critical` | The body, once. The label stays visible, so "Every minute" still reads as a repeat |
| `critical` options, `break` | Nothing, unless one holds `%%@take`. After a taken `break` the story ends |
| `par` | Branches together: the first message of each, then the second of each. Up to six branches |

The still shows every branch in full. During play, branches that weren't taken fade.

What happens where steps and branches meet:

- **In a branch that isn't taken**, steps and states don't play and aren't counted. A step there ends with its branch, and messages after the block belong to the step that was playing. So an author can write captions for both outcomes and move `%%@take` to switch. `check` lists the steps it left out, so nobody wonders where one went.
- **Inside `par`**, `%%@step` is an error, because the branches run at once. Put it before the block.
- **Without steps**, each round of a `par` is one step, and its caption joins the messages: "Shop to Email: Send receipt. Shop to Stock: Reserve."
- **`%%@take` in two branches** of one block is an error.
- **A step that never had a message** is allowed, as a pause with a caption. Flowcharts allow the same.

## How it looks

**Riley approves a mock before any of this is built.** One mock first: the checkout sequence above, mid-play, wide and at phone width side by side, because the phone decides most of the design. After a yes, dark, the still, a `par` with uneven branches, and a long one with every block type.

**The first mock is approved**, 23 December 2026: [checkout, mid-play](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-checkout.html). The set followed the same day, changed after a devil's advocate review: [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-dark.html), [still](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-still.html), [together](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-together.html) and [long](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-long.html). [DESIGN.md](../../DESIGN.md#sequence-diagrams) has the rules they locked.

The mocks answer these questions:

- **Participants** sit in a row at the top, drawn as Relay parts with their offset colors. Icons follow the flowchart rule: a queue, worker, gateway, client, host or outside service has one, and a plain service doesn't. `actor` needs a new person icon. They repeat at the bottom when the drawing is taller than 640 px. The repeat is decoration: it can't be clicked and screen readers skip it.
- **Messages** are horizontal links with the text above the line. The current one is action blue, as in flowcharts.
- **A dotted line is a reply.** In a flowchart, a dotted link that touches a queue or worker is pink and means "without waiting". That rule is off in a sequence, where the reply is what someone waited for. Mermaid's open arrow, `-)`, is the one that means nobody waits, so it takes the pink. The legend says "reply" and "without waiting" when they appear. A cross, `-x`, stays in ordinary ink with no legend entry. Mermaid defines only its shape, and authors use it for more than lost messages.
- **State** is written on the participant's line at the moment it changes, "Waiting · For the bank's answer". A wait has no bar for its length. The label turns from amber to a plain outline when the wait ends, and its row keeps the same size. Labels on neighboring lines get a row each, so two waits never overlap. Because the reader looks for the reply that ends the wait, the author guide should recommend a reason that names it. The part at the top shows a state only during play. On the still it would show one moment while the lines below show all of them. The reason is on the line only, or in the pinned name on a phone.
- **The still** has the diagram's title and no "Step 1 of 4" heading, unless the author picks a moment with `%%@poster`.
- **Blocks** are complete hairline outlines one for each branch, with the label inside at the top left. No side bars, brackets or dividers. The label is plain words followed by the author's text unchanged, from the table below.
- **Uneven `par` branches** stay stacked in source order and play together, lighting up two places. The labels say so without motion: "Together, 1 of 2" and "Together, 2 of 2". The side-by-side fallback isn't needed.

| Block | Label with text | Label without |
| --- | --- | --- |
| `alt` | "Either …", then "Or …" | "Choice 1", "Choice 2", and "Otherwise" for the last |
| `opt` | "Optional · …" | "Optional" |
| `loop` | "Repeats · …" | "Repeats" |
| `par` | "Together, 1 of 2 · …" | "Together, 1 of 2" |
| `critical`, and its options | "Must happen · …", "If this happens · …" | The same words alone |
| `break` | "May stop here · …" | "May stop here" |

### On a phone

A flowchart part is at least 84 px wide on a phone, so five don't fit in 328. A sequence needs its own small participant and its own crop.

- **Message text** gets a full-width line above its arrow, so columns don't have to be wide enough for it.
- **Participants** are columns with the name and its icon. With four or five, names sit in two staggered rows about 100 px wide, and an icon moves above a name too long to share its line, so "Notifications" has room without breaking.
- **During a step**, the drawing shows only the rows of that step, and a row of names in HTML stays pinned above it. That row also carries each participant's state and the button that opens it. The flowchart crop can't do this: it always keeps the boxes of the parts in the step, which here would mean everything from the top down to the current message.
- **Six or more participants** sit in one row of about 104 px columns and scroll sideways with the names moving along. A message that crosses more than one column keeps its text at the left end and names the other end below the arrow. The legend stays outside the scrolling part. Hiding the ones not in the step would make the rest jump left and right between steps.

## What each piece of Mermaid becomes

| Mermaid | Relay |
| --- | --- |
| `participant`, `actor`, `database`, `queue` | Part, person, store, queue |
| `boundary`, `control`, `entity`, `collections` | Plain part for the first two, store for `entity`, stacked part for `collections` |
| 26 arrow types | Five ends (filled, open, cross, half, none) at either end, on a solid or dotted line |
| Two-way message | Arrowheads at both ends. The dot goes from the first participant to the second and back |
| Message to itself | A small loop to the right of the line |
| `+`, `-`, `activate` | A narrow plain bar on the line, "busy" in the legend |
| `create`, `destroy` | The part is drawn on the row where it's created, and the line ends with a cross and "Printer ends" where it's destroyed |
| Notes | A note shape over the lines it names. Notes appear with the message above them |
| `box` | A group around the names only, with its color if it has one. Where a phone staggers the names, the legend lists the group's members instead |
| `rect` | A ground in its color, under the messages it holds |
| `autonumber` | Numbers before the message text, with the start and step the author set |
| `()` central connections | A small circle where the message meets the line |
| `link`, `links` | Safe addresses are listed in the text version. Others get `W_IGNORED` |
| `title`, `accTitle`, `accDescr` | Title, and the text for screen readers |
| Colors | As in [other diagrams](theming.md#phase-2-colors-in-the-source). Mermaid's sequence syntax only has them on `box` and `rect` |

## Inside other diagrams

A view path means the same thing whatever type is on either side of it.

| Opening | Inside it |
| --- | --- |
| A flowchart part or group | A sequence diagram |
| A sequence participant or `box` | A flowchart or another sequence |

Each later type joins both columns when it lands. The rules below don't mention a type where they don't have to, and the test that opens one type from another is a table that every new type adds its row and column to.

Three rules need care:

1. **The opened part can appear in its own sequence.** A flowchart inside Payments shows what Payments is made of, so Payments itself isn't in it. A sequence inside Payments usually does have a Payments participant, because the conversation is between it and the others. In a sequence, a participant with the ID of the opened part *is* that part. It's drawn solid, it can't be opened from there, and rename treats it as the same part. The same goes for a group: in a sequence inside Backend, a participant called `api` is the `api` in that group. Today a group's members aren't matched at all, so they'd count as new parts and rename would miss them.
2. **The others are the same parts as outside.** A participant whose ID matches a neighbor of the opened part is that neighbor, drawn dashed, as today.
3. **So a sequence can have no new parts of its own.** Today an interior needs at least one, and "3 inside" counts them. For a sequence the count is its messages, "6 messages", and the rule becomes at least one message. So `inside: number` becomes `inside: { type, count }` in the view, the scene and the index, where `type` is the kind of diagram inside. The words come from it: "3 inside", "6 messages", later "5 states", "4 tables" or "12 tasks". [Pictures](pictures.md) have a type and no count, "Pie chart", and the index allows a view with no parts for them.

## How it's built

| Stage | Reused | New |
| --- | --- | --- |
| Source | `%%@` parsing, `argumentsFor` | `source/mermaid/sequence.ts`: tree to `View`. `story/sequence.ts`: messages and commands to steps |
| Types | `Part`, `Group`, `Edge`, `Step`, `Facts` | `View.type`, and `View.sequence` with blocks, notes, activations and where participants start and stop |
| Views | `views.mjs`, `same.mjs` | The opened part's own ID, `inside` |
| Layout | Text measuring, part measuring | `layout/sequence.ts`. No ELK |
| Drawing | Part drawing, ink, legend, transcript | `render/sequence.ts`: lines, blocks, notes, activations, message ends |
| Player | Clock, controls, traveling dot, states | The names row, the crop by rows, fading untaken branches |
| Explorer | Camera, Back, paths | Accept the new `inside` label, and open from the names row |
| Author tools | `check`, sheet, `W_WIDE`, rename | "messages" in the summary |

`Geometry` keeps `boxes`, `routes` and `groups`, so the dot, the camera and click targets work as they do now. A sequence adds one optional field with its lines, blocks, notes and activation bars.

Layout is arithmetic. Rows go down in source order. Each column gap is the widest message that crosses it, found left to right, shared across the gaps a longer message spans. If that's wider than the column, message text wraps before anything else gives.

### Limits

The published format caps some of these lower today, so the source, layout and payload checks change together.

| | Now | For a sequence |
| --- | --- | --- |
| Participants | 24 parts | 12 |
| Messages | 40 links | 60 |
| Steps | 40 | 60, so one per message fits |
| Messages one after another in a step | 4 | 8 |
| Messages at once | 6 | 6 |
| Message text | 40 characters | 80, wrapped |
| Note text | None | 200 characters |
| Blocks inside blocks | None | 4 deep |

Past a limit, a marked sequence gives an error that names it. An unmarked one shows as source, with a warning.

## Phases

| Phase | Someone can | Done when |
| --- | --- | --- |
| 0. Mock | See what it will look like | Riley says yes to the first mock, then to the set |
| 1. Still | Read any sequence diagram in Relay, wide and on a phone | All 36 documentation examples and every valid Mermaid test case draw, or name the limit they hit. Someone has looked at each documentation example |
| 2. Together | Open a sequence from a flowchart and the reverse | The checkout example above works in both directions, with Back, rename and `%%@same`. A three-level chain, flowchart to sequence to flowchart, does too |
| 3. Play | Press Play on one with only `%%@relay 1`, or tell a story with steps | Checkout plays with the right branch. Pause, dragging, keyboard, reduced motion and the text version work as for flowcharts |
| 4. Everywhere | Use it in Playground, VS Code and the landing page | The author guide has a sequence section. The landing page's Payments opens to a sequence |

Phases 1 and 2 are useful without 3. The published data changes in 1 and 2, so they land before the next release candidate.

### Tests that matter most

- The still of an `alt` shows both branches, and playing shows only the taken one.
- A `par` with branches of different lengths plays together and ends with the longer one.
- Steps written in both branches of an `alt`: moving `%%@take` changes which play, and messages after the block stay with the right step.
- Two messages from A to B in one step play one after the other, and each keeps its own arrival mark.
- Payments in the flowchart and Payments in its sequence are one part: renaming either changes both.
- Leaving a sequence mid-play and coming back returns to the same moment.
- Sixty messages with only `%%@relay 1` publish and play to the end.
- At 328 px, five participants with long names have no overlapping text and nothing under 12 px.
- Tampered published data, such as a message to a missing participant, is refused.
