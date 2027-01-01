# Relay

Relay makes Mermaid diagrams well designed, interactive and animated. You write them in Markdown, with a few extra lines for the animation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/steamfield/relay/main/.github/images/mermaid-and-relay-dark.png">
  <img alt="A checkout system drawn twice from the same source. Mermaid draws six plain shapes and their arrows. Relay also shows what each part is, that the order is paid and closed, and that Payments has three parts inside." src="https://raw.githubusercontent.com/steamfield/relay/main/.github/images/mermaid-and-relay-light.png" width="840">
</picture>

Both drawings come from [the same Markdown](https://github.com/steamfield/relay/blob/main/apps/landing/src/diagrams/checkout.md). Relay's shows the last of its five steps.

[See it play](https://relay.steamfield.io/) · [Try it in Playground](https://relay.steamfield.io/playground/) · [Read the docs](https://relay.steamfield.io/docs/)

## Why I made it

I've always wanted good-looking system diagrams. Mermaid was a step in the right direction, but it never made them look good.

This matters more now that I design systems with AI agents. The agent draws the system it has in mind and I review it, so the diagram has to tell me as much as it can. You can write Relay's diagrams by hand, but it's built for agents first. [A skill](https://relay.steamfield.io/docs/agents/) teaches them to write a diagram, check it, look at the picture and fix it.

## Try it

[Playground](https://relay.steamfield.io/playground/) needs no install. Paste a Mermaid diagram you already have, and it stays in your browser.

With Node 24 or newer you can [check and preview](https://relay.steamfield.io/docs/command/) ordinary Mermaid without installing Relay first.

Save this as `checkout.md`:

````markdown
# Checkout

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@step save "The API saves it"
  %%@send api -> db
```
````

The `%%@` lines are for Relay. Mermaid skips them as comments. Check the file:

```sh
npx -y @steamfield/relay check checkout.md
```

```text
checkout.md: 1 diagram, 3 parts, checked for a 1088 px column

  line 3   3 parts   752 x 83   phone 168 x 287 of 328
```

The diagram on line 3 has no mistakes, and you see its size on a wide page and on a phone. A misspelled ID gets an error with its line and the IDs you could have meant.

Now play the two steps in your browser:

```sh
npx -y @steamfield/relay open checkout.md
```

This opens Playground with the diagram packed into the address, after the `#`. Browsers don't send that part, so nothing is uploaded.

## What it adds to Mermaid

- A diagram can [play what happens](https://relay.steamfield.io/docs/author-guide/#tell-a-story), one captioned step at a time. Messages move along the links, and parts show when they're working, waiting or done.
- A part can [open to show another diagram](https://relay.steamfield.io/docs/large-systems/), so the first drawing stays small enough to read.
- A task in a Gantt chart can [lead to the parts of the system it changes](https://relay.steamfield.io/docs/large-systems/#show-what-a-plan-will-change).
- Your site can draw every diagram in one of five [themes](https://relay.steamfield.io/docs/themes/) and in [your own colors](https://relay.steamfield.io/docs/colors/).

Steps work in flowcharts, sequences and state diagrams. Relay also draws ER and class diagrams, Gantt, pie and XY charts, mindmaps, timelines and Git graphs. The [author guide](https://relay.steamfield.io/docs/author-guide/) has an example of each.

## Where it runs

- [In a Markdown build](https://relay.steamfield.io/docs/publish/), as a remark plugin. The drawings are in the HTML, and a small script plays them.
- [In a Node script](https://relay.steamfield.io/docs/render/) that writes an SVG.
- [In your app](https://relay.steamfield.io/docs/reader/), as a reader for Markdown that arrives in the browser.
- [With a coding agent](https://relay.steamfield.io/docs/agents/). A skill for Claude Code and Codex, or an MCP server, lets the agent check what it drew and look at it.
- [In VS Code or Cursor](https://relay.steamfield.io/docs/vscode/), as a preview beside the file. Get it from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=steamfield.relay-diagrams). In Cursor, you install it from a file.

## Limits

Relay is new and made by one person. This is version 0.2.0, and the syntax and the API can still change.

GitHub doesn't run Relay. It draws a fence with its own Mermaid, without the steps, and npm shows only the text. This is how the fence from above looks here:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@step save "The API saves it"
  %%@send api -> db
```

If you stop using Relay, your diagrams are still Mermaid. A flowchart can have 60 parts, or 24 when it has steps. [Support and limits](https://relay.steamfield.io/docs/limits/) lists the rest, with the browsers Relay is tested in.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](https://github.com/steamfield/relay/blob/main/CONTRIBUTING.md) says how to set up the repository and what to put in a report.

## License

[MIT](https://github.com/steamfield/relay/blob/main/LICENSE)
