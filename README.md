# Relay

Relay draws the Mermaid diagrams in your Markdown: flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs. The drawings look finished without any styling. Comments in the same source animate what happens step by step, and a part can hold a diagram of its own. A task in a Gantt chart can lead to the parts of a system it changes.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@step saved "The store confirms the write"
  %%@send api -> jobs
  %%@state jobs done
```

Relay 0.1.0 is the first public release. Install it with `npm install @steamfield/relay`, or [try it in your browser](https://relay.steamfield.io/playground/).

## Try it

You need Node 24.

```sh
npm ci
npm start                                  # Playground and Read, http://localhost:4322/relay/
npm --prefix apps/landing ci
npm --prefix apps/landing run dev          # the landing page
npm run diagrams -- Examples/shop.md       # what Relay drew in a file, and what to fix
npm --prefix apps/cli ci
npm run build:cli
node dist/cli/relay.js --help              # the relay command, which ships in the package
```

[Write a diagram](docs/author-guide.md), [draw a large system](docs/large-systems.md), [install the library or the extension](docs/install.md), or see the [example documents](Examples/shop.md).

## What it does, and where to read about it

| Feature | How to write it | Every rule | Example |
| --- | --- | --- | --- |
| Flowcharts | [Guide](docs/author-guide.md#flowcharts) | [Reference](Language.md#supported-graph-language) | [shop.md](Examples/shop.md) |
| Stories, played step by step | [Guide](docs/author-guide.md#tell-a-story) | [Reference](Language.md#story-language) | [relay-walkthrough.md](Examples/relay-walkthrough.md) |
| Sequence diagrams | [Guide](docs/author-guide.md#sequence-diagrams) | [Reference](Language.md#sequence-diagrams) | [checkout.md](Examples/checkout.md) |
| State diagrams | [Guide](docs/author-guide.md#state-diagrams) | [Reference](Language.md#state-diagrams) | [plan-long.md](Examples/plan-long.md) |
| ER diagrams | [Guide](docs/author-guide.md#er-diagrams) | [Reference](Language.md#er-diagrams) | [plan-long.md](Examples/plan-long.md) |
| Class diagrams | [Guide](docs/author-guide.md#class-diagrams) | [Reference](Language.md#class-diagrams) | [The landing page's shop](apps/landing/src/diagrams/shop.md) |
| Gantt charts, with links to what a task changes | [Guide](docs/author-guide.md#gantt-charts) | [Reference](Language.md#gantt-charts) | [plan.md](Examples/plan.md) |
| Pie and XY charts | [Guide](docs/author-guide.md#charts-mindmaps-timelines-and-git-graphs) | [Reference](Language.md#charts-mermaid-draws) | [pie.md](Examples/pie.md), [xychart.md](Examples/xychart.md) |
| Mindmaps, timelines and Git graphs | [Guide](docs/author-guide.md#charts-mindmaps-timelines-and-git-graphs) | [Reference](Language.md#charts-mermaid-draws) | [mindmap.md](Examples/mindmap.md), [timeline.md](Examples/timeline.md), [git-graph.md](Examples/git-graph.md) |
| A diagram inside a part | [Guide](docs/author-guide.md#open-a-part), [large systems](docs/large-systems.md) | [Reference](Language.md#view-declarations) | [inside.md](Examples/inside.md) |
| Colors and a legend in one diagram | [Guide](docs/author-guide.md#colors) | [Reference](Language.md#colors-and-the-legend) | [colors.md](Examples/colors.md) |
| A team's own colors | [Install guide](docs/install.md#use-your-own-colors) | | |
| The `relay` command, links to Playground, and tools for coding agents | [Install guide](docs/install.md#check-a-file-from-the-command-line) | | |
| The VS Code preview | [Extension guide](apps/vscode/README.md) | | |

## Work on it

[AGENTS.md](AGENTS.md) has the commands, the map of the code and the rules, for people as well as agents. Run `npm run verify` before you commit.
