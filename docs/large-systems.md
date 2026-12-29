# Draw a large system

One drawing can hold about ten parts before people stop reading it. Past that, put diagrams inside the parts.

A reader opens the part they care about and comes back. This page assumes you've read [Write a Relay diagram](author-guide.md).

## Start with the drawing everyone sees

Name about ten parts a newcomer would recognize: Website, Orders, Background work. Give each one job in its subtitle. Leave out anything that only matters inside one of them.

Then write the inside of a part in the next fence, with nothing but blank lines between the two. Its path is the first diagram's ID, a dot, and the part's ID.

```mermaid
flowchart LR
  web[Website] --> orders[Orders] --> work[Background work]
  orders --> stripe[Stripe]

  %%@relay 1
  %%@view shop "Online shop"
  %%@kind stripe external
  %%@subtitle orders "From cart to paid"
  %%@subtitle work "Packing and mail"
```

```mermaid
flowchart LR
  orders[Orders] --> refunds[Refunds]
  refunds --> stripe[Stripe]
  refunds --> mailer[Mailer]

  %%@relay 1
  %%@view shop.work
  %%@same stripe shop.stripe
```

## Show how an inside connects to the outside

Any [type Relay draws](author-guide.md) can go inside a part, a participant, a state, a table, a class or a task. Use its ID in the path. A group, a named sequence box, a composite state or a namespace can also open a diagram. Notes, start and end marks, choices, splits, joins, the numbered regions of a state, the round ends of a class diagram and the sections of a Gantt chart can't.

Follow the arrows in the first drawing. Anything linked directly to Background work, in either direction, is its neighbor. Orders has a link to Background work, so Relay draws `orders` in the second drawing with a dashed outline. It belongs to the first drawing. When you open a group, links to the parts inside it count too.

An ID alone identifies a neighbor when both drawings have the same type, or when one is a flowchart and the other a sequence. Between any other two types the same word is a coincidence. If you put an ER diagram inside a flowchart, a table called `orders` is a new table even if Orders is a neighbor. That's usually what you want, because a table isn't a part of the system. When you do mean the part outside, write `%%@same orders shop.orders`. A Gantt chart never shares a part with another drawing, not even another Gantt chart, so its tasks use [`%%@changes`](#show-what-a-plan-will-change) instead.

You also need `%%@same` for a part that isn't a neighbor. Stripe has no link to Background work, so its ID alone would mean a new part. `%%@same stripe shop.stripe` says it's the Stripe from the first drawing. It's drawn dashed too, and isn't counted twice. The path has to lead to a part in an earlier diagram of the same set, where that part really lives.

## Choose what goes inside

Pick the type that answers the reader's next question about that part. A sequence shows what it says to its neighbors, a state diagram the stages of what it handles, an ER diagram the records it keeps and a class diagram its code. Here each part of an order system opens to a different type:

```mermaid
flowchart LR
  api[Order API] --> writer[Order writer] --> store[(Order store)]

  %%@relay 1
  %%@view orders "Orders"
```

```mermaid
classDiagram
  Checkout ..> Order
  class Order {
    +pay(method) Receipt
  }

  %%@relay 1
  %%@view orders.api
```

```mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Paid : card approved
  Placed --> Cancelled : card refused

  %%@relay 1
  %%@view orders.writer
```

```mermaid
erDiagram
  Order {
    int id PK
    date placed_on
  }
  Order ||--|{ "Order line" : contains

  %%@relay 1
  %%@view orders.store
```

Readers see “2 classes” on Order API, “3 states” on Order writer and “2 tables” on Order store. A part with a flowchart in it says “3 inside”, and one with a sequence “2 messages”.

## Split a drawing that is already crowded

When a drawing has grown too big, move some of its parts into a diagram of their own. Choose parts that do one job together and have few links to the rest. `npx -y @steamfield/relay extract shop.md shop --parts packing,labels,mail --id delivery --label Delivery` moves three of them into a new part called Delivery.

Delivery takes their place, and the next fence holds the three parts with the links between them. A link between a moved part and one that stayed is in both drawings. In the first it ends on Delivery, and inside it ends on the same part as before. The command lists every such link, so you can check that the first drawing still says something true. Two or more identical links without a label become one. To move a whole group, give its ID, and the new part takes the group's title.

Every other line of the file stays as you wrote it. If a step, a style, a plan or another diagram names one of the parts, Relay says on which line and changes nothing. It splits only flowcharts.

To explain one part instead, `npx -y @steamfield/relay add shop.md shop.orders --type sequence` puts a diagram inside it, with its neighbors already there and a few words to replace.

[Playground](https://relay.steamfield.io/playground/) and `npx -y @steamfield/relay preview` do both under **Edit parts**, where you can also change a part's name.

## Write links in the order people read

Relay reads your links from top to bottom to decide what goes first. Start with whoever sets things off, such as Customer, and follow the main path to its end. Then write the side routes, the failures and the replies. When links go round in a circle and nothing leads into it, the part you name first is drawn first.

Put words on a link when its reason isn't obvious. “On failure” tells a reader more than another bare arrow. `==>` marks the main route.

In a flowchart without a story, a reader can select a part to follow its links. The rest of the drawing fades, and lists called From and To name each connected part with the words on its link. That makes a drawing with thirty links readable, but only if the links have names.

## Put a chart inside a part

When the reader's next question is about amounts, ideas or history, put a pie chart, an XY chart, a mindmap, a timeline or a Git graph inside the part. The [author guide](author-guide.md#charts-mindmaps-timelines-and-git-graphs) says when each is the right one. Here Support opens to the reasons people write:

```mermaid
flowchart LR
  buyers[Buyers] --> support[Support] --> returns[Returns]

  %%@relay 1
  %%@view help "Help for buyers"
```

```mermaid
pie
  title Why buyers write
  "Late parcel" : 42
  "Wrong size" : 30
  "Broken item" : 18

  %%@relay 1
  %%@view help.support
```

Readers see “Pie chart” on Support. A chart has no parts of its own, so nothing opens inside it and it adds none to the total.

## Show what a plan will change

When work on the system has dates, put a [Gantt chart](author-guide.md#gantt-charts) in the same file, before or after the system, with a sentence between them. This one plans work on the order system above:

```mermaid
gantt
  title Refunds
  excludes weekends
  %%@relay 1
  %%@view refunds
  %%@changes cancel orders.writer.Cancelled
  %%@changes records orders.store.Order orders.api
  Let customers cancel an order :cancel, 2027-02-01, 10d
  Record every refund :records, after cancel, 5d
```

Point at the deepest part that says enough. `orders.writer.Cancelled` opens Order writer with that state tagged, and `orders.writer` alone would only tag Order writer in the first drawing. A part drawn dashed belongs to another drawing, so use its path there. When a task's parts are in different drawings, it opens the closest one around all of them. The second task opens Orders and says “Changes Order store and Order API”.

What is planned for a part is listed under the drawing inside it, or under the drawing that shows it when nothing is inside. Each lists the first three tasks and counts the rest.

## Show an exchange inside a part

For a sequence, take the online shop from the top of this page and add a third fence after its two. Start it with `sequenceDiagram`, then write `%%@relay 1` and `%%@view shop.orders` on separate lines. Add `web->>orders: Place order` and `orders->>stripe: Charge card`. Readers see “2 messages” on Orders.

In that sequence, `orders` is Orders itself. Website and Stripe are its neighbors. All three already appear in the first drawing, so the sequence adds no parts to the total. A sequence inside another drawing needs at least one message. A flowchart needs at least one part of its own.

To open a group, give it an ID with `subgraph backend[Backend]`. For a sequence box, choose a name no other box or participant uses. A sequence inside either one can reuse the ID of the group or box and the IDs of its members. Those participants belong to the drawing above, so you can’t open them again from that sequence.

## Keep a short exchange in the same fence

In a flowchart or state diagram you can write the diagram right where you name the part. Here, opening Orders shows the two messages that place an order and charge the card.

```mermaid
flowchart LR
  web[Website] --> orders --> stripe[Stripe]
  mermaid orders["Orders"] {
    sequenceDiagram
    web->>orders: Place order
    orders->>stripe: Charge card
  }

  %%@relay 1
  %%@view shop "Online shop"
```

Put the opening `{` at the end of the line and the closing `}` on its own line. The diagram inside can be any type. The part gives it the title Orders and the path `shop.orders`. Leave out `%%@view` inside the braces. If the inner diagram uses Relay commands, give it its own `%%@relay 1` too.

Other Mermaid viewers need Mermaid 13 for the braces, and an older one can't draw the fence at all. Use separate fences when your file is read there too, when the diagrams get long, or when you want to open a group, a composite state, a participant, a table or a class. You can nest diagrams in braces four levels deep. A connected set can hold up to 50 views, including the first drawing. Give each part just one diagram, either inside the braces or in a separate fence.

## Link straight to a part

Relay doesn't change the page's address, so a link that opens a part is something your site sets up. Read the part's path from the address and pass it on when the page starts its figures:

```js
import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'

const article = document.querySelector('main')
const path = new URLSearchParams(location.search).get('view') ?? undefined
const loaded = await loadPlayers(article)
const figures = mountArticle(article, { path })
for (const result of [loaded, figures]) if (!result.ok) console.error(result.diagnostics)
```

An address that ends in `?view=shop.work` then opens Background work. This is for the first figure on the page. `rootIndex: 1` picks the second. If you remove a part later, an old link opens the nearest part above it. Text that isn't a path at all, such as `?view=%%`, is an error, and none of the figures start.

Give the first drawing an ID with `%%@view`, or the link won't last. A drawing that holds others in braces works without one, but Relay names it by its place in the document, `diagram` or `diagram-2`. Add another diagram above it and every path inside it changes. With `%%@view shop "Online shop"` the path stays `shop.orders`.

## Keep each drawing readable

A left-to-right drawing that doesn't fit its column is drawn top to bottom instead. Relay warns you with `W_FOLD`, says how many pixels it needed and lists the names worth shortening. If the names are already short, take a step out of the longest path or move some parts inside another. Phones always get their own layout, so you don't need to plan for them. The exception is a sequence with six or more participants, which scrolls sideways there.

`W_WIDE` means a drawing is wider than its column and readers will have to scroll. Move some of its parts into a diagram of their own.

The warnings assume a column of 1088 pixels. If your site is narrower, pass `--width` to the command and `width` when you publish, or set `relay.columnWidth` in VS Code.

## Check all of it

`npx -y @steamfield/relay check` lists every drawing in a file with its size and what to fix, and `npx -y @steamfield/relay sheet` puts them all on one page. In VS Code, **Relay: Show All Views** does both. Problems lists errors and warnings even with the preview closed. In code, `checkMarkdown(markdown, 1088, { plain: 'warn' })` from `@steamfield/relay/author` returns each view with its size, its parts and what to fix.

To change a part's ID, use `npx -y @steamfield/relay rename`, or in VS Code put the cursor on it and use Rename Symbol. The ID changes in links, commands, view paths and every diagram that shows the part. A box or group that uses its ID as its title shows the new name. Separate labels and captions stay as you wrote them. If any diagram can’t use the new ID, Relay names that diagram and leaves the file alone.
