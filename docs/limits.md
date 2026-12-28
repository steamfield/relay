# Support and limits

What Relay runs on, how much one diagram can hold, and what readers see without scripts or on GitHub.

## Where it runs

- The library and the `relay` command need Node 24 or newer. The package is ESM only.
- Published pages and the reader need a browser with ES2023 support. Published playback and Playground are tested in Chromium, Firefox and WebKit, and everything else mostly in Chromium.
- The [extension](vscode.md) needs VS Code desktop 1.128.0 or newer, or a compatible Cursor build. VS Code for the Web and virtual workspaces aren't supported.

Relay hasn't been tested with screen readers, on physical phones and tablets, or with HTML sanitizers.

## How much one diagram can hold

A diagram over a limit gets `E_LIMIT`. The way out is usually to [put some of it inside a part](large-systems.md).

| Diagram | Limit |
| --- | --- |
| Flowchart | 60 parts, 100 links and 16 groups |
| Flowchart with steps | 24 parts, 40 links, 6 groups and 40 steps |
| Sequence | 12 participants, 60 messages and 60 steps |
| State diagram | 30 states, 60 links and 16 groups |
| State diagram with steps | 24 states, 40 links, 6 groups and 40 steps |
| ER diagram | 30 tables, 60 links and 16 groups, with 40 rows in a table |
| Class diagram | 30 classes, 60 links and 16 namespaces, with 40 rows in a class |
| Gantt chart | 60 tasks, 12 sections, 8 markers, 100 links from `after` and 100 years |
| Pie chart | 24 slices |
| XY chart | 8 series of 60 values, and 60 names on an axis |
| Mindmap | 60 topics |
| Timeline | 20 sections, 40 periods and 120 events |
| Git graph | 100 commits and 12 branches |

A task in a Gantt chart can change up to six parts, all in one system in the same document. The text of one diagram can take 32 KiB. A document can have 2 MiB of text and 50 selected fences. The command and MCP tools check up to 50 ordinary Mermaid fences separately from the 50 marked ones. Relay warns once and skips any further ordinary fences. The [local preview](command.md#preview-and-save) opens up to 200 files.

A flowchart part name or sequence message can have 300 characters. Relay warns above 80 with `W_LONG`. Other part names, group titles and flowchart link text have a limit of 80. That includes the names of sequence participants. Link text in a flowchart can span five lines. Each break counts as one character.

Only flowcharts, sequences and state diagrams play steps. Relay never runs a script from the source. It leaves out callbacks with a warning, and refuses a `javascript:` address or a script tag in a label. A part, state, class or task can link to a web page, an email address or a path on your site.

## Without JavaScript

A [published page](publish.md) keeps its drawings, connections and written steps when scripts are off or fail. Diagrams inside a part appear one after another. Playing the steps and opening a part need JavaScript. The [reader](reader.md) and Playground need it for everything, because they draw in the browser.

## Content security policy

Published pages work with this policy:

```text
default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; worker-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
```

Send it as an HTTP header, because browsers ignore `frame-ancestors` in a `meta` tag. Relay needs no `'unsafe-eval'` and no other origin.

- `font-src 'self'` lets a page load Bitter or Rubik from its own origin. Import `@steamfield/relay/fonts/bitter.css` or `@steamfield/relay/fonts/rubik.css` to use one. Without the stylesheet or if the font fails to load, the drawing uses the system font.
- `worker-src 'self'` is only for a [reader](reader.md) with a worker. A reader that fetches its Markdown also needs `connect-src`.
- `'unsafe-inline'` for styles covers the `style` attributes on charts and on parts an author colored, and the styles in an SVG from `renderSvg` that you paste into HTML. Without it those colors turn black in dark mode, and the text on them can disappear. Flowcharts, sequences and state diagrams without such colors look the same either way.

## On GitHub and in other Mermaid viewers

GitHub doesn't run Relay. It draws a `mermaid` fence with its own Mermaid, where the `%%@` lines are comments. Readers get the plain diagram without steps or colors from Relay, and connected diagrams one below the other. To give them the drawing, [export an SVG](render.md) or add a [Playground link](command.md#share-a-link).

Relay reads Mermaid 13. A viewer with an older version may refuse newer syntax. A diagram written inside a part with `mermaid id { … }` needs Mermaid 13, and [a few shape names](author-guide.md#other-mermaid-viewers) need Mermaid 12.

If you stop using Relay, your Markdown needs no change. The fences are still ordinary Mermaid.
