# Write a Relay diagram

Put a flowchart in a `mermaid` fence in Markdown. Story steps are optional.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]
```

**Paste a flowchart.** Links can repeat, double back or connect several parts with `&`. IDs can contain dashes and dots. Use `<br/>` for line breaks and `title` in front matter to name the diagram.

```mermaid
flowchart LR
  order-api["Orders<br/>API"]-->cache & db[(Order store)]
  order-api-->|retry|order-api
  cache---|same network|db
```

The reader, Playground and VS Code draw it unmarked. A site needs `%%@relay 1` after the graph, or `plain: true` in its build.

**Choose a [shape](#shapes).** Either end of a link can have an arrow, circle (`--o`), cross (`--x`) or nothing (`---`).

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

**Mermaid alone** treats `%%` lines as comments and shows each graph separately without playback.

**Group parts** with `subgraph one`, `subgraph Your laptop` or `subgraph local[Your laptop]`. Finish with `end`.

**Leave more room.** On a wide page, `--->` skips one column and `---->` skips two. In a top-to-bottom drawing they skip rows. Extra dashes beyond that make no difference.

```mermaid
flowchart LR
  order[Order] ---> ship[Ship]
  ship ~~~ receipt[Receipt]
```

The invisible link `~~~` puts Receipt after Ship without drawing a line. Use `~~~~` or `~~~~~` to skip one or two columns. An invisible link can't carry a message. A label on it gives `W_IGNORED`. On a phone Relay ignores the extra spacing and invisible links.

A thick arrow (`==>`) marks the main route in a plain graph. A story draws it at normal weight, because heavy lines there mean a part is held.

**When something is wrong**, the message gives a code, a line and a repair. `E_REFERENCE`, for example, means a step names a part or link the graph doesn't have. Renaming a label does not change captions, so update those yourself.

## Shapes

Use any name below in `a@{ shape: doc, label: "Receipt" }`. Relay keeps the label for `icon` and `img` and warns about omitted pictures.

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
