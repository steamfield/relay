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

Use a neighbor's ID again and Relay knows it's the same part. Orders is next to Background work in the first drawing, so `orders` in the second one is drawn dashed, as a part that lives elsewhere.

Stripe isn't next to Background work, so its ID alone would mean a new part. `%%@same stripe shop.stripe` says it's the Stripe from the first drawing. It's drawn dashed too, and isn't counted twice. The path has to lead to a part in an earlier diagram of the same set, where that part really lives.

## Keep each drawing readable

A left-to-right drawing that doesn't fit its column is drawn top to bottom instead. Relay warns you with `W_FOLD`, says how many pixels it needed and lists the names worth shortening. If the names are already short, take a step out of the longest path or move some parts inside another. Phones always get their own layout, so you don't need to plan for them.

`W_WIDE` means a drawing is wider than its column and readers will have to scroll. Move some of its parts into a diagram of their own.

The warnings assume a column of 1088 pixels. If your site is narrower, set `relay.columnWidth` in VS Code, or pass `width` when you publish.

## Check all of it

In VS Code, **Relay: Show All Views** puts every drawing on one page, with the errors and warnings above them. While **Relay: Open Side Preview** is open, they are in Problems too. In code, `checkMarkdown` from `relay-diagrams/author` returns each view with its size, its parts and what to fix.

To change a part's ID, put the cursor on it and use Rename Symbol. The ID changes in links, commands, view paths and every diagram that shows the part. Titles and captions stay as you wrote them.
