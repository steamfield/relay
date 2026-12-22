# 031 Authoring large systems

**Status:** proposed, 22 December 2026. Delivery: [Plans/authoring.md](../Plans/authoring.md).

## The problem

The landing page's online shop is 15 connected diagrams in one Markdown file. An agent wrote it. The syntax was no trouble: all 15 compiled on the first try. Nearly all the effort went into finding out what Relay had drawn, and it took four throwaway scripts:

| What the author needed to know | What Relay said | What it took |
| --- | --- | --- |
| Did the drawing keep its direction? | Nothing. Seven of 15 left-to-right drawings had become narrow columns | A script that printed every layout's size |
| By how much did it miss? | Nothing, although the layout engine had just measured it. At 960 px, Orders missed by 2 px | Trial and error on label lengths |
| What does it look like? | One view at a time, in a browser | A script that opened and photographed each view at four widths |
| How many parts are there? | Nothing | A script, and a wrong answer: Stripe is drawn in three views and counted three times |
| What breaks if I rename this? | An error for each path left behind, one build at a time | Editing by hand |

A person in the VS Code preview has the same gaps. An agent has them worse, because it can't glance at a preview: whatever isn't printed or saved to a file doesn't exist for it.

## The loop to support

Write, check, look, fix. Relay supplies each step as a function that takes Markdown and returns data or text, in `relay-diagrams/author`. VS Code uses them now, and so does `npm run diagrams` inside this repository. The published command and the MCP server in [Plans/agent-tools.md](../Plans/agent-tools.md) will use the same functions. Every warning names the column width it was checked against, because a site can publish at a width the editor doesn't know.

```text
$ npm run diagrams -- shop.md --width 1020
shop.md: 15 diagrams, 90 parts, checked for a 1020 px column

  shop                     10 parts   1000 x 389   phone 184 x 1096
    shop.web                6 parts   1000 x 335   phone 196 x 623
    shop.orders             7 parts    470 x 627   phone 196 x 899   turned, needs 1022

shop.md:172 warning W_FOLD Orders is written left to right but drawn top to bottom. It needs 1022 px and its column has 1020.
  To save 2 px, shorten a name or subtitle, at about 8 px a character: Order API (up to 31 px). Or take a step out of its longest path.
```

## Decisions

1. **Say when a drawing turned.** A new warning, `W_FOLD`, for a marked `LR` or `RL` diagram whose wide drawing came out top to bottom. It gives the width needed, the width available and the parts where shorter text would help. Drawings don't change. A graph with 18 or more parts is laid out for density and never reads across, so there it says to split the graph instead. A second warning, `W_WIDE`, covers a drawing that is wider than its column and will scroll. Both are warnings, so strict builds still pass, and readers never see them. Phone drawings turn by design and are never reported.
2. **Sum a document up.** `checkMarkdown` returns every view with its parts, sizes, fit and findings. `describe` turns that into the text above.
3. **Show every view at once.** `renderSheet` lays every view of a document out on one HTML page, wide or phone. VS Code shows it as **Relay: Show All Views**, with a `relay.columnWidth` setting for sites that publish narrower. In this repository `npm run diagrams -- <file> --out <folder>` writes the page and one picture per view, so an agent can open just the ones it changed.
4. **`%%@same id path.to.part`** says a part here is one already drawn in an earlier view. It is drawn dashed, like any part that belongs elsewhere, and isn't counted again. Ordinary Mermaid viewers ignore it. IDs that merely match stay separate parts, as today.
5. **Rename a part everywhere.** `renamePart` changes a part's ID in every place that means that part: links, commands, the paths of views inside it, outside connections in those views, and `%%@same`. It refuses if any other part would change meaning. VS Code's Rename Symbol uses it. Titles and captions are prose and stay as they are.
6. **A one-page guide to large systems,** beside the author guide.
7. **A view is as tall as its drawing in the landing page's large system.** The space under short views goes away and the height eases between views.

## Not doing

- A published command, a skill, links into Playground or an MCP server. [Agent tools](../Plans/agent-tools.md) plans them as the next piece of work.
- Changing how layouts are chosen, or shrinking labels automatically. The author decides what to cut.
- Relaxing the rule that connected fences follow each other with no prose between.
- A sheet in Playground. The warning appears there already.
- Opening the original from a `%%@same` part.
