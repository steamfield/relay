# Write a Relay diagram

A Relay diagram is a Mermaid flowchart with optional story steps underneath. Put it in a `mermaid` fence in Markdown. The graph alone is a complete diagram:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
```

**Tell a story.** After the graph, add `%%@relay 1`, then a step with a caption and the message it sends. The packet follows the arrow.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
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

**Rules that differ from Mermaid.** Write one statement per line with spaces around arrows. Styles, classes, click actions and nested groups are not accepted. A thick arrow (`==>`) marks the main route in a plain graph. A story draws it at normal weight, because heavy lines there mean a part is held.

**When something is wrong**, the message gives a code, a line and a repair. `E_REFERENCE`, for example, means a step names a part or link the graph doesn't have. Renaming a label does not change captions, so update those yourself.
