# Write a Relay diagram

A Relay diagram is a Mermaid flowchart with optional story steps underneath. Put it in a `mermaid` fence in Markdown. The graph alone is a complete diagram:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
```

**Bring a flowchart you have.** Paste an ordinary Mermaid flowchart and Relay draws it as it is. Links work without spaces, with `&`, twice between the same parts and back to the same part. An ID can hold dashes or dots, `<br/>` breaks a name or a link's text into lines, and a `title` in front matter becomes the diagram's title.

```mermaid
flowchart LR
  order-api["Orders<br/>API"]-->cache & db[(Order store)]
  order-api-->|retry|order-api
  cache---|same network|db
```

The reader, Playground and VS Code draw it unmarked. A site needs `%%@relay 1` after the graph, or `plain: true` in its build.

**Say what a part or a link is.** `docs` draws a stack of sheets and `note` a comment about the system. A link can end in an arrow, a circle (`--o`), a cross (`--x`) or nothing (`---`), at either end.

```mermaid
flowchart LR
  scan[Scanner] --o files@{ shape: docs, label: "Scanned pages" }
  why@{ shape: note, label: "Deleted after<br/>30 days" } -.- files
```

**Tell a story.** After the graph, add `%%@relay 1`, then a step with a caption and the message it sends. The packet follows the arrow.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
```

Put an ID with anything but plain letters, digits, `_` and `-` in quotes: `%%@send "api.v2" -> db`. When two links join the same parts, name one in the graph and send along it with `via`:

```mermaid
flowchart LR
  till[Till] card@-->|card| bank[Bank]
  till -->|cash| bank
  %%@relay 1
  %%@step pay "The customer pays by card"
  %%@send till -> bank via card "Charge"
```

**Wait, then reply.** `%%@state` sets a part to `idle`, `running`, `waiting`, `done` or `failed`, with an optional reason. It changes when the step's messages arrive and lasts until you set it again. In `%%@send`, the sender always comes first, so a reply is `lab -> desk` even though the graph only draws `desk --> lab`. `%%@poster` picks the step shown before anyone presses play.

```mermaid
flowchart LR
  desk[Help desk] --> lab[Repair lab]
  %%@relay 1
  %%@poster quoted
  %%@step ask "The help desk asks for a quote"
  %%@send desk -> lab "Quote?"
  %%@state desk waiting "Awaiting quote"
  %%@step quoted "The lab sends its price"
  %%@send lab -> desk "Quote"
  %%@state desk done
```

**Refuse, release, try again.** Add `blocked` after a label when the receiver turns the message away. `%%@owner lock docs` shows that Docs holds the lock, and `-` releases it. A held part must be released before another can take it.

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
  %%@state site waiting "Lock held"
  %%@step release "Docs finishes and releases the lock"
  %%@owner lock -
  %%@step retry "Site tries again and gets the lock"
  %%@send site -> lock "Acquire"
  %%@owner lock site
  %%@state site running
```

**Open a part.** Name the outer diagram with `%%@view`, then put the inside of `lab` in the next fence as `repairs.lab`, with no prose between them. Reusing the ID `desk` shows where the outside connection enters.

```mermaid
flowchart LR
  desk[Help desk] --> lab[Repair lab]
  %%@relay 1
  %%@view repairs "Repairs"
```

```mermaid
flowchart LR
  desk[Help desk] --> intake[Intake] --> bench[Workbench]
  %%@relay 1
  %%@view repairs.lab
```

**In a viewer that only knows Mermaid**, `%%` lines are comments. Readers see each graph with its names and arrows, and no captions, states or playback. Nested views appear as separate diagrams.

**What Relay doesn't draw yet.** Other diagram types, shapes such as `([Start])`, colors and classes, `click`, links longer than `-->`, links to a group, and nested groups. Write a group as `subgraph id[Title]`. This one fails with `E_UNSUPPORTED`:

```text E_UNSUPPORTED
flowchart LR
  start([Start]) --> pay[Payments]
```

Without `%%@relay 1`, such a diagram stays with Mermaid and you get a warning.

A thick arrow (`==>`) marks the main route in a plain graph. A story draws it at normal weight, because heavy lines there mean a part is held.

**When something is wrong**, the message gives a code, a line and a repair. `E_REFERENCE`, for example, means a step names a part or link the graph doesn't have. Renaming a label does not change captions, so update those yourself.
