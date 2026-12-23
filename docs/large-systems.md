# Draw a large system

One drawing can hold about ten parts before people stop reading it. Past that, put diagrams inside the parts. A reader opens the part they care about and comes back. This page assumes you've read [Write a Relay diagram](author-guide.md).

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

A flowchart, a sequence or a state diagram can go inside any of the three. Use the ID of a part, a participant or a state in the path. A group, a named sequence box or a composite state can also open a diagram. Notes, start and end marks, choices, splits, joins and the numbered regions of a state can't.

Follow the arrows in the first drawing. Anything linked directly to Background work, in either direction, is its neighbor. Orders has a link to Background work, so Relay draws `orders` in the second drawing with a dashed outline. It belongs to the first drawing. When you open a group, links to the parts inside it count too.

An ID alone identifies a neighbor when both drawings are state diagrams, or when each is a flowchart or a sequence. If you put a state diagram inside a flowchart, a state called `orders` is a new state even if Orders is a neighbor. Use `%%@same orders shop.orders` to show that you mean the same part.

Stripe has no link to Background work, so its ID alone would mean a new part. `%%@same stripe shop.stripe` says it's the Stripe from the first drawing. It's drawn dashed too, and isn't counted twice. The path has to lead to a part in an earlier diagram of the same set, where that part really lives.

## Show an exchange inside a part

A sequence can go inside a flowchart, and a flowchart can go inside a participant. For example, add a third fence after the two above. Start it with `sequenceDiagram`, then write `%%@relay 1` and `%%@view shop.orders` on separate lines. Add `web->>orders: Place order` and `orders->>stripe: Charge card`. Readers see “2 messages” on Orders.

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

Put the opening `{` at the end of the line and the closing `}` on its own line. You can start the diagram inside with `flowchart`, `sequenceDiagram` or `stateDiagram-v2`. The part gives it the title Orders and the path `shop.orders`. Leave out `%%@view` inside the braces. If the inner diagram uses Relay commands, give it its own `%%@relay 1` too.

Other Mermaid viewers need Mermaid 13 for the braces, and an older one can't draw the fence at all. Use separate fences when your file is read there too, when the diagrams get long, or when you want to open a group, a composite state or a sequence participant. You can nest diagrams in braces four levels deep. A connected set can hold up to 50 views, including the first drawing. Give each part just one diagram, either inside the braces or in a separate fence.

## Link straight to a part

Relay doesn't change the page's address, so a link that opens a part is something your site sets up. Read the part's path from the address and pass it on when the page starts its figures:

```js
import { loadPlayers, mountArticle } from 'relay-diagrams/bootstrap'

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

The warnings assume a column of 1088 pixels. If your site is narrower, set `relay.columnWidth` in VS Code, or pass `width` when you publish.

## Check all of it

In VS Code, **Relay: Show All Views** puts every drawing on one page, with the errors and warnings above them. While **Relay: Open Side Preview** is open, they are in Problems too. In code, `checkMarkdown` from `relay-diagrams/author` returns each view with its size, its parts and what to fix.

To change a part's ID, put the cursor on it and use Rename Symbol. The ID changes in links, commands, view paths and every diagram that shows the part. A box or group that uses its ID as its title shows the new name. Separate labels and captions stay as you wrote them. If any diagram can’t use the new ID, Relay names that diagram and leaves the file alone.
