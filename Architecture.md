# Relay architecture

Build one TypeScript library with separate imports for compilation, browser playback, document reading and Markdown integration. The web app and editor extension consume those entries. Compile once, lay out the entire story before playback and draw any instant from elapsed time. The server can emit a meaningful still. The browser needs only the prepared scene and a clock to animate it.

The [quality bar](Quality-bar.md) takes precedence over layout engine convenience. [Language.md](Language.md) owns syntax and timing. [DESIGN.md](DESIGN.md) owns visual semantics.

This describes the code as it is, with the reasons for the decisions that would be expensive to reverse. The [project tracker](Plans/tracker.md) says what's next. The [engineering guide](RFCs/README.md#module-handoffs) records what each module promises the others.

## Reading Mermaid

`src/source/mermaid/` alone imports Mermaid packages, all pinned at 13.0.0. Relay uses their parsers and draws every diagram itself. `parse.ts` calls Mermaid's parsers and turns their ranges and errors into Relay's. `flowchart.ts` walks the syntax tree with a list of what Relay draws, and refuses everything else at its token. `header.ts` finds out the type, `preamble.ts` reads the front matter, directives and direction, `pictures/` has a reader for each chart, `parts.ts` and `shapes.ts` a part, `connectors.ts` a link, `groups.ts` a group, `styles.ts` the colors an author writes, `clicks.ts` web links, `embeds.ts` a diagram written inside a part, and `labels.ts` text. `tags.ts` separates formatting from placeholders and unsupported HTML. `ids.ts` has Mermaid's reason for refusing an ID. Outside the folder, `scanner.mjs` splits the `%%@` lines from the graph and joins what each half says.

The parser is in the compiler, never in the player, the explorer or the bootstrap. The web app loads it after its first script, and VS Code in a worker. `scripts/bundles.mjs` checks each entry.

These modules in `src/` hold what several folders share. Each is about one thing, and there is no file for helpers in general:

- `links.ts` names links. An ID an author wrote is kept, and the others are `from>to`, then `from>to#2`. `linkBetween` decides which link two parts mean. A published page leaves out an ID equal to `from>to`.
- `paths.ts` joins, splits and spells view paths. A stored path is percent-encoded IDs joined with dots, so a dot inside an ID can't split it. An author writes the same path with quotes, and `spelledPath` turns one into the other wherever a person reads it.
- `parts.ts` says which parts a view counts as its own. Neighbors from outside and notes aren't counted.
- `groups.ts` says who is in which group, at any depth.
- `address.ts` decides which web addresses may become links.
- `limits.ts` says how much a diagram of each type can hold. The reader of the source, the story, layout and the payload check all take their counts from it. `payload/plan-data.ts` has a copy of one, for the same reason as `plan-words.ts` below.
- `read-options.ts` reads the options a host passes, without running any code in them.
- `sentences.ts` joins names and counts things in the sentences Relay writes. `plan-words.ts` has a copy of `joined`, because a page with a plan has no bytes left for a shared file.
- `outline.ts` has the sizes that layout, the payload check and the drawing must agree on, such as the sheets of a stack and where a link can meet a part.

## Diagram types

A flowchart is the default. Any other type is named in `View.type`, and has one optional field of its own beside the shared parts, links and groups. A sequence has `View.sequence`, with its messages and blocks in source order, and `Geometry.sequence`, with its lifelines and frames. A participant is a part and a message is a link, so opening a part, the traveling dot, click targets and team colors work the same in every type.

`source/mermaid/sequence.ts` reads a sequence and `sequence-text.ts` finds the text of its messages. `sequence-blocks.ts` reads blocks, notes, boxes and bars, and `sequence-menus.ts` its links. One folder up, `sequence-commands.ts` places the `%%@` lines written between messages. `story/sequence.ts` groups the messages into steps, following the branch the author took. `layout/sequence.ts` places it with arithmetic, without ELK. `render/sequence.ts` draws it, and `payload/sequence.ts` checks what a page carries about it. `src/sequence-words.ts` has the words Relay adds, so all of them measure, draw and check the same text.

`source/mermaid/state.ts` reads a state diagram, and `state-marks.ts` its starts, ends, choices and bars. They are parts with a `mark`, under IDs no author can write, and composite states are groups, so a state diagram has no field of its own on `View`. `reading.ts` holds what the readers of state, ER and class diagrams share. `layout/structure.ts` tries the arrangements for the page's width, `layout/marks.ts` sizes the marks, and `layout/strip.ts` stacks a phone's column, with its rows in `strip-rows.ts` and the links beside it in `strip-lanes.ts`. `render/state.ts` draws it, `render/structure-text.ts` writes its links as sentences, and `payload/state-scene.ts` checks what a page carries about it. `src/state-words.ts` has the words Relay adds.

`story/states.ts` holds the rules for where something is in a state diagram, and the compiler, the drawing, the text version and the check of a published page all read them there. `story/state-steps.ts` plays the sends an author wrote, refuses the ones that can't happen and adds the moves that follow by themselves, such as from a start to the first state.

ER and class diagrams are tables with links between them, so they share everything after the reader. `source/mermaid/er.ts` and `class.ts` read them. A part's fields and methods are its `sections`, and the words at a link's ends are on the link. `layout/table-plans.ts` tries the arrangements, up to three columns on a wide page and one on a phone, `layout/rows.ts` measures the rows and `layout/end-words.ts` the words at the ends. `render/tables.ts` draws them, `render/relation-ends.ts` the marks where a link meets a table, and `payload/tables-scene.ts` and `tables-geometry.ts` check the result before publishing. `src/table-words.ts` has the words Relay adds. Neither type plays, so a published figure carries no scene and loads no code.

A Gantt chart is a view too, called a plan in the code. Tasks are parts, sections are groups, and `after` is a link that is never drawn. What only it has is in `View.plan` and `Geometry.plan`. `source/mermaid/gantt.ts` reads it, and `source/gantt/` works out the dates in UTC, because Mermaid's own scheduler comes with its renderer. `date-format.ts` reads a date strictly, `days-off.ts` knows the days that don't count, `schedule.ts` says when each task starts and ends, and `problems.ts` has the messages. `layout/gantt.ts` places it with arithmetic: `gantt-wide.ts` puts names beside the bars and `gantt-phone.ts` above them, `gantt-axis.ts` picks the dates along the top and `gantt-bars.ts` places each bar. `render/gantt.ts` draws it with `gantt-bars.ts` and `gantt-legend.ts`, `gantt-text.ts` writes its text version, and `gantt-sections.ts` cuts a long one into sections that open on a phone. `payload/gantt-scene.ts` checks the result. `src/plan-dates.ts` turns a published day into a number and back, and `src/plan-words.ts` has the words Relay adds. `%%@changes` ties a task to a part of another diagram. `markdown/changes.ts` looks the part up once every diagram has compiled, `publish/links.ts` finds the figure it's in once all are written, and `author/changes.ts` finds the paths a rename has to change.

A plan never plays, but a page's script adds to it. `player/playable.ts` keeps two things for that. `stills` holds what a page does with a figure that never plays, and the player calls it when the figure is shown and undoes it when it's left. `sessions` has the explorer mounted on each root, so a task can open a view of another diagram. The script gets it when it's loaded, because a link under a system can lead to a plan that hasn't been shown yet. `player/gantt.ts` is loaded only for a page with a plan. Neither it nor what it imports may take a value from a module the bootstrap has, because the bundler would then split the first download in one more piece, and that costs more bytes than are left. `payload/plan-data.ts` and `plan-wire.ts` read and write its data.

Relay draws pie charts, XY charts, mindmaps, timelines and Git graphs, and the code calls each a picture. A picture is a view with one part named `picture`, so opening it from a part, its place in the index and the way back work as they do for any view. What it says is in `View.picture`, and the finished drawing in `Geometry.picture`. It never plays, so a page carries only its SVG and words.

- `source/mermaid/pictures/` has a reader for each type. It returns the data, options and author colors. `graph.ts` builds the view for all five.
- `picture/types/` lists each chart's theme variables, settings and limits. `kinds.ts` collects them.
- `picture/draw.ts` chooses a drawer by kind and checks the result. Each kind has its own folder for layout and markup. The drawers share text measurement, wrapping, shapes and keys in `picture/drawing/`. They draw at the size a reader sees. If wrapping makes the phone drawing too large, the wide one scrolls in its place.
- `picture/drawing/roles.ts` gives each color a role. `color/picture-paint.ts` finds its color in each mode, so one drawing serves light, dark and a team's colors.
- `picture/svg.ts` checks the marked SVG at layout and again when reading a payload. `parseMarked` accepts only the elements, attributes and colors a chart can have. `render/picture.ts` writes fresh markup from the checked drawing. `render/words/` has its text version.

To add a chart, write a reader, a table in `types/`, a drawer and its words, and register each beside the others.

The explorer hides every view but the open one, and a browser can't scroll to a hidden one. `explorer/address.ts` opens the view that a followed link or the page's address names. An address that names no view leaves the open one alone, so a page can keep routes of its own there. The explorer loads it by itself on every page with connected views, because the first download has no room for it. If it doesn't arrive, only links to hidden views are lost.

Every page can play a flowchart. The code that checks, draws and plays a sequence is in `player/sequence.ts` and what it imports, and `player/state.ts` has the same for a state story. `loadPlayers` in `player/playable.ts` loads each when the page has one. A host awaits that before it mounts. The reader registers them at once, because it compiles them anyway. `render/drawing.ts` draws the type it's given. `payload/index.ts` and `render/svg.ts` add every type for everything that runs before publishing. `scripts/bundles.mjs` fails when the player, the explorer or the bootstrap imports one up front, refuses Mermaid’s renderer even in deferred imports, caps the layout entry at 570 KiB gzip and limits what a page loads to 13 KiB for a sequence, 9 KiB for a state story and 8 KiB for a plan.

## Colors

`src/color/ink.ts` holds Relay's own colors, light and dark, and the build writes the figure's variables and `tailwind.css` from it. `src/color/` turns a team's ten roles into a palette with the same tokens. `value.ts` parses, blends and measures, `derive.ts` works out the shades that follow from each role, and `roles.ts` checks the option and collects the warnings. `jobs.ts` says which color a part or a group earns. `author.ts` turns the colors written in a diagram into ones that can be read where they are drawn.

A palette is worked out once, when a document is prepared. Every colored shape carries its token next to its fixed color. An exported file uses the color, and a page's stylesheet goes by the token, so two roles with the same value can still differ in the dark. The player redraws from the palette in the published data, which `src/payload/palette.ts` checks first.

## Themes

`theme` picks how a diagram looks, and `mode` picks light or dark. `src/theme/` is data and the check of the option. `look.ts` has the values each choice can have, `themes.ts` the five themes with their colors, and `own.ts` the type of a team's own. `read.ts` checks the option, puts the host's `colors` over the theme's and passes the result to `src/color/`, so contrast is checked once, on the colors that are drawn.

The look goes on the prepared diagram as `Diagram.look`, beside its palette. Relay's own look leaves it out, so those pages carry nothing about themes. Layout never gets it, which is why a theme can't move anything.

`render/look.ts` turns the look into numbers and a print. A print draws each part, group, bar and sample in its color. `render/print.ts` says what one has to do, and `render/prints/` has the five: `offset.ts` for Switchboard, `halftone.ts` for Press, `inline.ts` for Blueprint, `outline.ts` for Transit and `side.ts` for Blocks. `sizes.ts` has the numbers of every choice, and brings `link-room.ts`, which thins links that would touch, `print-ink.ts`, which picks letters that can be read on a print, and `paper.ts`, which draws the grid. Three rules keep prints apart from each other and from the page:

- A print never imports another, because that would move code between the files a page loads.
- It never uses an ID, so two copies of a drawing can be on one page.
- A color it works out itself goes out in both modes under the token `shade`, or it would stay light on a dark page. `prints/shades.ts` has the helpers.

Code that draws before publishing has all five, from `prints/all.ts`. A page starts with `offset.ts` only. A figure in another look names its print in `data-print`, and `loadPlayers` loads that print and `sizes.ts` through `player/prints.ts`. `scripts/bundles.mjs` fails when the player, the explorer or the bootstrap has any of it up front. A figure whose print didn't load stays a still. When a page mounts a figure with data, `payload/look.ts` checks the look in it.

`src/fonts/` has Bitter and Rubik with their stylesheets and licenses, and the build copies it to `dist/fonts/`. A drawing only names its font. The host imports `@steamfield/relay/fonts/bitter.css` or `rubik.css`, and without it the text is in the system font, in the same places.

## From source to a page

### Core and render

The root entry has `compile` for the body of one fence and `prepare` for a view that is already resolved. The Markdown entry resolves roots, boundaries and diagnostics before layout. Both make the same immutable version 1 scene, with wide and compact geometry, measured labels, step checkpoints and a transcript. [contract.ts](src/contract.ts) has its shape, and [contracts.test.mjs](tests/contracts.test.mjs) checks it.

`render/` draws a checked scene without ELK or a Markdown parser. The caller gives a figure an ID that is unique on the page and loads the figure stylesheet once. A figure has a responsive poster and text, and only a story carries inert scene data. A standalone SVG can show a settled step.

### Publish

`publish/` resolves the whole document before it prepares any view. The remark plugin inserts only generated subtrees. `publish/ties.ts` says which figures lead to which, once all are written. The validation entry reports positions and repairs without layout.

### Player and explorer

The [player](https://github.com/steamfield/relay/blob/research-archive/evidence/017/README.md) samples the prepared scene and draws on measured SVG routes, so no parser or layout runs during playback. The host loads the figure and interactive CSS once, and mounts one player for a standalone figure or one [explorer](https://github.com/steamfield/relay/blob/research-archive/evidence/019/README.md) for a connected section. The explorer mounts only the visible player, moves the whole map around a visible target and saves a checkpoint for each view before it leaves. Going back restores focus, scroll and paused time. Destroy the owner before you replace its markup.

`player/trace.ts` lets a reader follow the links of a flowchart without a story. It loads after the figure, reads the ends of each link from attributes on the published SVG, and keeps the selection on the map, so a rebuilt figure and a return from another view can pick it up. `figure.ts` marks a flowchart with 8 links or more with `data-follow`, which keeps room for the button before the code arrives.

### Reader

The [reader](https://github.com/steamfield/relay/blob/research-archive/evidence/020/README.md) chooses Markdown blocks before it loads layout, and publishes them the way remark does. Its prose renderer escapes HTML an author wrote and shows an image's description in place of an external request. It returns HTML apart from the editable source. `reader/execution.ts` runs one render at a time, in a worker or on the page, and `reader/session.ts` keeps the reader's place when a new one arrives. [bootstrap.ts](src/reader/bootstrap.ts), for pages that are already published, has no parser or graph engine.

### Apps

The [web app](apps/web/app.mjs) has one local worker for each session, and an update replaces the work before it. The reader keeps roots that didn't change mounted, and finds an edited view by the position of its block. Distinct document IDs keep replacements apart. The host checks the revision, the range and the bytes around it again before Apply. The step chosen for an export doesn't depend on the playhead. The [VS Code extension](apps/vscode/README.md) compiles in a local worker and sends figures to a restricted panel. Jumping to source and saving stay in the extension host.

## Author tools

`@steamfield/relay/author` tells someone who can't see a drawing what Relay drew, and edits a document safely. [RFC 031](RFCs/031-authoring.md) has the reasons. The layout engine reports whether a left-to-right drawing had to turn and what width it needed. Publishing turns that into a warning on the view. The author entry sums the document up as data and text. It reads no files and starts no processes, so the VS Code extension, `npm run diagrams` and the `relay` command all call the same functions.

`relay` ships inside the package, bundled into `dist/cli/`. It's its own npm project in `apps/cli`, because it's written with Effect and the library shouldn't depend on that. The bundle holds Effect and leaves `@steamfield/relay/*` out, so the command runs the library it was installed with. It knows nothing about diagram types: it prints what the author entry returns. [The command guide](docs/command.md) describes its output and exit codes. `services/finder.ts` expands folders and patterns for checks and previews. `core/check-many.ts` combines reports. The command and MCP tools call `checkMarkdown` with `plain: 'warn'`. In `src/markdown`, `document.ts` tracks which blocks have no Relay commands and `advice.ts` turns their errors into warnings.

`commands/preview.ts` passes options to `core/preview.ts`. In `apps/cli/src/preview/`, `server.ts` serves the page and change stream, `access.ts` checks the host, origin and token, and `files.ts` watches files and checks revisions before saving. `protocol.ts` defines the messages. `scripts/web/local.mjs` builds `apps/web/preview/` into `dist/preview/`. The page's `app.mjs` uses `connection.mjs` for requests and `document.mjs` to decide when two edits need a choice.

In `src/author/`, `commands.ts` describes the commands and `cursor.ts` finds the argument under the cursor. `complete.ts` and `explain.ts` supply suggestions and hover text to the extension's `language.mjs`. In the extension, `repairs.mjs` offers the quick fixes. `problems.mjs` checks open Markdown independently of `preview.mjs`, which follows the selected file even after its tab closes. The grammar and snippets live in `syntaxes/relay.json` and `snippets/relay.json`.

Four functions in `src/author/` edit a document: `renamePart`, `relabelPart`, `addInside` and `extractParts`. Each returns the new Markdown and its edits, or a diagnostic. `edits.ts` holds what they share. In `extract/`, `plan.ts` decides what moves, crosses or stops the edit, `write.ts` writes it from the author's own text, and `verify.ts` compiles the result and accounts for every part and link. A mistake in the writing is then a refusal, never a wrong document. The command, the MCP tools and Playground's `parts.mjs` call these and hold no rules of their own.

Pictures come from the Chrome or Edge already on the computer, driven over a pipe so that no port is open. The MCP server in `apps/cli/src/mcp/` is plain promises over functions it's given, without Effect, so a hosted server can reuse it.

`@steamfield/relay/link` packs a document's diagrams into the part of a Playground address after `#`, and unpacks them. It has no Markdown parser or layout engine: a caller hands it a compiled document. The command, the MCP server and Playground share it, which is why all three leave the surrounding text out.

## Module rules

Values go one way between folders, and no module uses itself through others. `tests/architecture.test.mjs` has the list of what each folder may import and fails on anything else, and `scripts/bundles.mjs` checks what each entry ends up loading. Types are free, because they're gone when the code runs. If a change needs a new direction, add it to the list in the same change and say why in the commit.

Something two modules need goes in the nearest folder that owns the subject, under a name that says what it's about. Two similar pieces that can change for different reasons stay two.

## Data flow

```text
Markdown code node ──┐
                     ├─ source + origin → parser → validated graph + steps
JS source string ────┘                                 │
                                 ┌─────────────────────┴─────────────────┐
                                 │                                       │
                          timeline compiler                      measure all states
                                 │                                       │
                   snapshots + transfer windows                 route each layout
                                 └─────────────────────┬─────────────────┘
                                                       │
                                          prepared diagram, version 1
                                             │                   │
                                     frame at poster       frame at time t
                                             │                   │
                                    SVG + transcript      browser updates
```

Send only safe, serializable drawing data to a precompiled page. Keep the parser, source locations, layout engine and Markdown packages out of the player. Browser-only authoring imports the compiler separately.

## Public boundary

`package.json` lists every entry, and `tests/candidate/consumer.test.mjs` pins what each one exports.

| Entry | Operation | Result |
| --- | --- | --- |
| Core | `await compile(source)` | Validated prepared diagram with wide and compact layouts, story and text equivalents. No browser globals. |
| Core | `renderSvg(diagram, { layout, mode, step, theme, colors })` | Self-contained still of a selected settled step or the poster. Default wide and light. Use concrete colors and no external resources. The file names a theme's font and doesn't contain it. |
| Core | `renderFigure(diagram, { instanceId, mode, theme, colors })` | HTML figure with responsive stills, description, readable ordered transcript and optional versioned player payload. Mode defaults to auto. |
| Browser | `await loadPlayers(element)` | Load the code that plays the diagram types in an element, and the prints of their themes. Await it before `mount`, `mountExplorer` or `mountArticle`. A flowchart in Relay's own look needs nothing more, and ER and class diagrams and pictures never play. A Gantt chart doesn't either, but following a task to what it changes and back needs its code. A figure whose type or print isn't loaded stays a still. |
| Browser | `mount(figure, { autoplay, loop })` | Enhance an existing story figure. On success, provide a controller with `play()`, `pause()`, `replay()`, `select(stepId)` and `destroy()`. Both options default false. |
| Browser | `mountExplorer(root, options)` | Enhance a resolved set of views, including static maps. Own the visit stack and the current player. Return a controller with `current()`, `player()`, `open(path)` and `destroy()`. `open` shows a view without moving focus or scrolling. |
| Author | `completionsAt(markdown, offset)`, `explainAt(markdown, offset)` | Suggestions or an explanation at the cursor in a Relay command. |
| Reader | `await renderMarkdown(markdown, { instanceId, plain, theme, colors })` | Sanitized article HTML, original block ranges, prepared figure references and per-block diagnostics. Invalid document input fails as a whole. |
| Reader | `mountReader(element, { plain, theme, colors, worker })` | Start an article session. Use `await reader.update(markdown, {documentId, mode, theme, colors})`, which keeps every open view and step, `current()`, `article()`, `cancelPending()` and `destroy()`. Use `mountArticle(element)` for precompiled HTML. |
| Publish | `remarkRelay({ plain, theme, colors })` | Async transform following [selection rules](Language.md). Default false. Preserve original document positions. |
| Publish | `await prepareDocument(markdown, { plain, theme, colors })` | Every figure in a document, with its findings and a validation report. |
| Author | `await checkMarkdown(markdown, column, { plain })`, `describe(name, summary)` | Every view with its size, parts, fit and findings, as data or as text. |

Use a discriminated result for public operations. Success returns the value. Failure returns diagnostics with code, message, source range when available and remediation. An unexpected dependency exception becomes a contextual error with its cause retained for the host. The build integration raises a file-positioned build error. The Markdown transform emits static figures and groups connected runs under a scoped root with their view index. The site bootstrap mounts a single figure or a connected root once. The root owns navigation and mounts only the current story player. The host sets autoplay and loop policy independently of source. A running controller reports runtime failures to the host and restores static content. Reject wrong types, unknown options, non-finite values and invalid step IDs before altering a working figure. Calling `destroy` twice is safe. Other commands after teardown return a lifecycle diagnostic.

A figure ID is a stable, page-unique prefix from the host or Markdown block ordinal plus page key. Require `instanceId` for direct figure rendering. Validate the prefix and scope every SVG ID, marker, clip, title and description by instance and layout. Standalone SVG exports own their document. For inline use with multiple copies, use the figure API. No global renderer configuration or document-wide selector.

## Module ownership

| Location | Responsibility | Dependency rule |
| --- | --- | --- |
| `src/core` | Compose parsing, story compilation, layout and serialization for standalone and document consumers. | Owns the compiler entry. No host imports. |
| `src/payload` | Validate and serialize versioned prepared data. | Browser decoder stays independent of the compiler. |
| `src/source` | Read the graph with Mermaid's parser and the `%%@` lines with Relay's, map offsets and validate references. | Pure. Only `mermaid/` imports a Mermaid package. |
| `src/links.ts`, `src/paths.ts`, `src/parts.ts`, `src/groups.ts`, `src/address.ts`, `src/limits.ts`, `src/read-options.ts`, `src/sentences.ts`, `src/outline.ts`, `src/sequence-words.ts`, `src/state-words.ts`, `src/table-words.ts`, `src/plan-dates.ts`, `src/plan-words.ts` | Name links, spell view paths, count a view's own parts, follow groups, check web addresses, hold the limits, read a host's options, join names in sentences, read the days of a plan, and keep the sizes of outlines and the words Relay adds to every type but a flowchart. | Pure. No parser, so the browser entries can use them. |
| `src/color` | Hold Relay's palette, check a team's and an author's colors, color charts and warn about contrast. | Pure. Holds the palette, and uses no other folder. |
| `src/theme` | Hold the five themes, check the `theme` option and merge its colors with the host's. | Pure. Uses only `src/color`. |
| `src/fonts` | Hold the two fonts of the themes, with their stylesheets and licenses. | No code. |
| `src/story` | Compile immutable snapshots and sample `frameAt`. Derive the transcript from the same resolved actions. | No geometry, timers or DOM. |
| `src/picture` | Draw charts at reading size, check their marked SVG and give each color a role. | The drawers use no DOM, clock, system fonts or Mermaid packages. |
| `src/layout` | Measure node variants, place ranks and ports, route links, verify free space, build distance tables. | Knows sizes and graph IDs. Receives no running clock. |
| `src/render` | Generate escaped SVG and semantic HTML. Share attribute and text decisions between static output and dynamic patches. | Consumes prepared data. No calls back into layout. |
| `src/player` | Read prepared data, bind controls, adapt visibility and motion preferences, patch the visible drawing and release resources. | No compiler, Markdown or graph engine import. |
| `src/explorer` | Own view history, checkpoints, transitions and the current player. | Consumes a resolved view index. No Markdown or layout imports. |
| `src/markdown` | Check for orphaned Relay commands before selection, resolve adjacent views, translate errors, assign figure prefixes and insert generated output. | Block and view resolution accept plain records. Document assembly calls the core preparation entry. No dependency on a host app. |
| `src/publish` | Prepare every view of a document, render its figures, index connected views and collect findings. Holds the remark plugin. | Consumes resolved documents. No DOM. |
| `src/link` | Take a document's diagrams, and pack them into a link or read one, up to 2 MiB. | Consumes resolved documents. Standard web APIs only, so it runs in browsers, Node and Workers. |
| `src/author` | Sum up what was drawn for an author, lay every view out on one page, draw one view, and find, rename, add inside and move parts. | Text in, data or text out. No files, processes or DOM. |
| `src/reader` | Parse the whole document, retain positions, render safe prose and isolate figure failures. | Shares fence selection with `src/markdown`. No editor dependency. |
| `apps/web` | Read and Playground views, file handling, local editing, copy and export. | Uses the reader, compiler and player. No upload service. |
| `apps/landing` | The marketing page. Every diagram on it is published by the library at build time. | Uses the public entries through `file:../..`. Its own lockfile and tools. |
| `apps/vscode` | Dedicated side preview, drawings in the standard Markdown preview, commands, editor diagnostics and saved exports. | Bundles library code and local assets. Keep VS Code imports out of the library. |
| `apps/cli` | The `relay` command. `preview/` serves local files. `Output` prints command results and one table maps errors to exit codes. | Calls the public entries. No diagram logic. Its own lockfile and tools. |
| `Examples` and `tests` | Contract fixtures, HTML and Markdown consumers, accessibility and reference comparisons. | Consume the packaged entry points in integration tests. |

Keep one library package with ESM subpaths. Build the static app and VSIX as separately installable artifacts from the same release revision. The library builds with `tsc` and tests with `node --test`. No API service, database, media encoder or framework dependency is needed.

## Shared document behavior

Parse the document structurally. Normalize each candidate into its original fence, body, info word, enclosing indentation, document range and a map of body offsets back to original lines. Use a common selector for remark, the browser reader and editor tokens. The [Markdown spike](https://github.com/steamfield/relay/blob/research-archive/evidence/005/README.md) found that remark retained CRLF and both adapters could expand a leading tab. Normalize newlines for compilation. Keep original UTF-16 line starts, container prefixes and explicit spans for surviving text. A single fence-wide offset delta can target the wrong character. Translate verified half-open spans to one-based diagnostics or zero-based editor positions once at the boundary. Fall back to a block diagnostic when a range is ambiguous. Key operations by document identity, revision and block. Use revision-checked range edits to preserve surrounding text. Never use global search and replace.

Render a failed figure as an escaped diagnostic in a successful reader result. A strict build reports the same error with its file location. Reject unreadable or non-string documents and wrong option types with `E_INPUT`. Start with a 2 MiB UTF-8 document limit and 50 selected fences per document, checked before layout. In `warn` mode another 50 ordinary fences fit, with one warning for the rest. Report `E_LIMIT` without silently dropping content. Validate the per-diagram limits independently. Queue work with bounded concurrency and prioritize visible figures. Measure latency on the mixed fixture and stress the limits before freezing them.

The browser app bundles a local Markdown parser, styles, type metrics and compiler. Block raw HTML, active embeds, remote image loading and unsafe link schemes. Keep images as alt text in the standalone reader. Allow safe links only on explicit action. Avoid fetching document references or executing workspace code. Never put imported text in telemetry, cloud URLs, persistent storage or diagnostics outside the current session. This covers Relay-controlled processing. Other host plugins retain their own policies.

[VS Code](Plans/03-motion/apps/06c-vscode.md) exposes **Relay: Open Side Preview** with a local webview and the shared reader. The [ownership control](https://github.com/steamfield/relay/blob/research-archive/evidence/006/claim.log) lost all three marked blocks to a competing Markdown plugin, so Relay's own panel stays the one that always works. In the standard preview, a markdown-it rule marks the fences Relay answers for, and a script in that page compiles and plays them. It compiles there because VS Code asks for the HTML synchronously, and refreshing it later reloads the page. The rule itself reads the document on the extension thread, without a layout, which takes about 10 ms for 48 diagrams. The extension host owns the text buffer, diagnostics, selection and save dialog. Capture the URI, document version and panel generation together. A late result must match all three, including after a panel reopens on the same URI and version. Validate the operation, original range and view identity before any jump or export. Restrict scripts and asset roots to the bundle. Never accept arbitrary paths or commands from a preview. Previews, **Relay: Show All Views** and Rename Symbol each run their own worker, so neither a layout nor their parsing blocks the editor. Refuse a rename when the document changed while it ran.

On close or replacement, abort queued work, discard late results and destroy each mounted player exactly once. Reader teardown releases the document's handlers and generated DOM. A failed new document preserves the prior document. A failed edit to the current block may show that block’s prior result only if its identity is certain. Invalidate export actions until corrected. Keep compiler costs separate from the precompiled playback budget.

## Document navigation · v1

For [nested diagrams](specs/2026-12-14-nested-diagrams.md), keep each prepared diagram independent. The document layer indexes [view paths](Language.md#view-declarations) by document revision, root block and local path. Validate parent links against each parent's node and group table. Match only direct outside neighbors by stable ID. `%%@same` names the home of any other shared part by its path, and the resolver accepts only a part that is local to an earlier view of the run. Generate component counts, paths and the ordered outline from one resolved model, excluding boundary parts from counts. Include their connections in text equivalents. The parser returns a recoverable declaration and spans alongside body errors when possible. A broken child disables only that branch and its dependents. A strict build reports the original failure. The document resolver scopes every lookup to the containing run, including when two roots share a name. Leave valid peers reachable and retain invalid source for repair.

Use the same bounded, versioned index for static and animated trees. The document resolver computes topology. The payload module owns encoding and validation. The publisher writes one index per connected root. When the host supplies `theme` or `colors`, the section carries the palette in its index and CSS variables. A standalone figure carries its own variables and includes the palette in its scene if it has a story. Before hiding any figures the explorer validates the index and checks each binding against the actual DOM in that root. A damaged index or mismatched target preserves the ordered fallback for that root. Other roots remain independent.

Render titled figures in source order first. Only after successful enhancement, present one at a time in the shared region. Bind HTML navigation controls to measured component bounds with generated IDs. Keep standalone SVG inert. On failure or print, expose the ordered figures again. Navigation can mount without a story or clock. Use the same grouping and mount logic for reader and remark output.

For an adjacent view, measure the selected face and the visible destination before moving the camera. Pan and scale both SVG scenes about a shared point. Keep transient layers inert, scoped and outside the live drawing. Use only prepared geometry. Release the layers synchronously on replacement, reflow, destruction or a reduced-motion change. Restore the parent pan at the same width before computing the reverse path. Use a short fade for branch changes, skipped levels or an unavailable anchor. See [the navigation rules](specs/2026-12-14-nested-diagrams.md#what-makes-the-zoom-feel-graceful).

Store a per-instance visit stack, active path and per-view checkpoint with player mode, elapsed time, selected step and focus target. On departure pause explicitly, cancel pending autoplay and loop intent, and release the hidden player's scheduling resources. Restore via the existing frame sampler, without replaying events. Apply live reduced-motion changes to saved checkpoints too. A return is paused or still at its unstarted poster or completed outcome. Never copy a state between views. Follow the [tested transitions](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md). Back pops a visit. Choosing an ancestor truncates at its last visit, or replaces the current view when skipped on entry. Superseding an entrance discards its destination unless the reader already used a plate inside it. Cancel stale focus, speech and animation callbacks. Preserve the [selected outcome](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest) alongside time in every checkpoint. Restoring full motion at a step boundary must leave that outcome visible until Continue. On teardown discard checkpoints, history, handlers and pending work. Keep the host's URL. A jump from a plan adds one entry so browser Back returns to the task, unless the host [turns history off](Apps.md#host-behavior).

## Decisions and tradeoffs

### Use Mermaid's grammar and own the scene

Mermaid's parser reads the graph, and Relay reads its own `%%@` lines. Resolve node declarations, group membership and links before commands. Give every link an ID, because two parts can have several. Keep declaration order for stable ties. Preserve source spans through validation. Report the first problem in a block.

Mermaid 13's parsers give the exact range of every name and need no browser, which a parser of our own existed to provide. They also keep Relay right as the syntax grows. The costs are size, in the compiler only, and a syntax tree that Mermaid doesn't document as stable. Pinning the exact version and keeping it in one folder contain that. Before an upgrade, run `tests/mermaid-cases.test.mjs`, which reads Mermaid's own 405 flowchart sources: each has to match Mermaid's parts and links, or be refused at an exact place. [RFC 032](RFCs/032-mermaid.md#1-use-mermaid-13s-parsers-instead-of-extending-ours) has the comparison.

Using Mermaid's rendered SVG as an animation surface would tie state and hit targets to generated element structure, and would leave insufficient control over label measurement and responsive ports. So Relay draws its own scene.

### Compile snapshots so seeking has no history

Compile each step into ordered phases, one to four in a flowchart, up to nine in a sequence and up to 12 in a state diagram, with absolute departure and arrival times. Encode a snapshot at entry to each step and the ordered writes for each phase. The [payload comparison](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md#scale-retest) favored full snapshots on two small compressed stories. Timed writes reduced raw and compressed size on both 160-phase cases. Keep a single wire format and use complete boundary snapshots as the correctness oracle. A snapshot includes node state, detail and owner independently. At the stated limits a flowchart has at most 160 phases. Resolve IDs and validate against the preceding snapshot. Derive summary rows from the explicit neighbor list. Reject invalid ownership and duplicate traversals before layout. A static graph has only the initial snapshot.

At preparation, resolve each send in a flowchart against its forward graph edge first. Fall back to the reverse edge with reversed path distance and terminal. Keep the logical sender and recipient in the transcript. A blocked send ends at the refusal mark. The receiving node’s health and ownership change only through explicit valid writes. Include phase and source range in diagnostic context.

`frameAt(diagram, t)` clamps finite time, locates the active step and phase, and reads the last settled snapshot plus any transfers in flight. Read the checkpoint for the selected step and apply its settled phases in order. Return normalized travel progress and direction. The renderer maps progress to distance on the active path, preserving the fraction on resize. Never replay earlier animations to seek. At a phase boundary apply the preceding writes and display the next transfers at progress zero in one paint. At step settlement retain the last mark per traversed link and the complete ordered account of all phases. At story end hold the last outcome.

Expose `start`, `settleAt` and exclusive `end` in story milliseconds for every step. `settleAt` is the final arrival, or `start` when no send occurs. A named step runs from `start` to `settleAt` and pauses there even on the last step. Reduced motion and explicit outcome inspection go straight to `settleAt`. Keep the selected ID separate from clock time. Continue includes the remaining reading pause. Reaching the story end through playback changes the primary action to Replay. Use these rules for saved view checkpoints, direct inspection, SVG export and the poster image. The unstarted playhead stays at zero.

Sample the drawn path by cumulative distance, including bends. Derive all motion, including subtle running indicators, from the same elapsed time. Resolve message callouts during layout. Emit structured transfer descriptions with the prepared data so the compact view, transcript and exported description share identical ordering, names and outcomes.

### Generate Switchboard from source

The [platform](Examples/platform.md) is the first layout benchmark. Read the [handoff](Plans/01-design/01-claude-mocks.md) for comparison targets. Keep the engine behind a measured-graph interface. Relay owns type metrics, component variants, ports, grouping, labels, accessibility and validation. Test which crossing reduction and orthogonal routing tasks the engine can handle before adding further passes.

Keep control of compact geometry and settled-step selection. The [matched Cinegram comparison](https://github.com/steamfield/relay/blob/research-archive/evidence/008/README.md) reproduced delivery timing but its default 328 px preview reduced the worker name to 5.84 px and selecting a step returned its start. An alternative player needs to accept Relay’s measured geometry and select settled outcomes through a supported interface.

Resolve [emphasis](Language.md#route-emphasis) once at compilation, independent of rank order or geometry. Keep authored thickness, layout priority and runtime ownership separate. Split crowded ranks before preferring stores under writers. Avoid implying ownership of a shared store. Merge common segments only for compatible static routes with distinct terminals. Keep separate edge identities for narration, reverse travel and inspection. Reject candidates whose shared paths make the destination ambiguous.

### Pay for layout once

Use [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html) via elkjs 0.12.2 in [009](RFCs/009-proof.md#layout-cases-to-repeat). The [engine comparison](https://github.com/steamfield/relay/blob/research-archive/evidence/001/README.md) found zero platform crossings with ELK. Dagre needed a custom router and rank splitter and still overlapped routes. ELK costs 481,319 gzip bytes versus 17,083 for Dagre. The 22.6 ms warm median is for a single platform layout with estimated boxes. The complete compile budget covers all width attempts, text and preparation.

Keep ELK behind the measured graph boundary. It handles layered placement and orthogonal routing. Relay assigns ports using the whole story, reserves headings, splits over-wide rows and rejects invalid candidates. Compare a bounded set of layer limits, then try stacking related parts within their group. Exclude temporary ordering links from the output. Reconsider the engine if Relay ends up replacing its router or cannot preserve legibility and responsiveness.

Opening raw Markdown in Read, Playground or VS Code pays compilation cost. Load that code separately from the precompiled player and measure a local worker before choosing the browser execution path. Scope each result to a document revision. Published diagrams must play with the layout engine absent.

Use the [002 measurement strategy](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md#layout-retest) for the proof. Generate per-weight advance data offline. Keep fontkit, file access and browser measurement out of the shared calculation. Measure and draw the same NFC display text with kerning and ligatures off, explicit spacing and a 1 px allowance per line. Preserve original source offsets, identifiers and edits. Flag estimates outside the measured repertoire. Check actual ink on each target platform and reflow before accepting a suspect fit. Publish chosen line breaks and a metrics version so playback needs no tables or font request.

1. Measure wrapped text and glyph slots with a versioned font metric set available to server and browser. Include every step's status, longest detail, group heading, subtitles, summary rows, owner names, edge labels and transfer callouts. Use conservative fallback widths for unsupported glyphs. Treat unavailable font metrics as a layout risk in the feasibility test.
2. Compute intrinsic layouts for compact and wide reading. Preserve decluttered peer order with deterministic input sorting, fixed algorithm settings and pinned versions. Reserve separate exit ports for concurrent paths and separate lanes for opposite edges. Include final arrowheads and labels in collision detection.
3. Try a bounded second pass with extra rank spacing and label clearance if a route collides. For narrow figures allow vertical ranks and side routes. Permit a larger intrinsic scrollable drawing for general graphs. If overlaps remain, return `E_LAYOUT` with the affected elements. Do not accept the scroll fallback on the reference set at 360 px.
4. Prepare compact story focus from the active step’s participants, affected owners and outcome context. Cache geometry per distinct participant set within the payload budget. Keep it stable within each step. Switching between focus and the full map preserves time and selected destination. Resize and navigation never trigger layout during playback. Emit both layouts with one accessible description and one set of controls. Select using a container-size rule based on measured minimum readable widths. Render at intrinsic size or within the safe scale range. With no container-query support, keep the compact version usable. Never run graph layout on a playback frame.
5. On resize, sample the same story time into the newly visible layout. A hidden copy must never expose an old state on first display. For these small graphs prefer patching both copies if it meets the frame budget. Keep the duplicate SVGs out of the accessibility tree. Print a separate static poster or restore the poster for print, then return to the exact prior state.

Use SVG for the illustration and HTML for buttons and prose. A canvas would need a parallel text and export path. Standalone SVG needs a title and description, a matching viewBox and no HTML foreign objects. On the page, the figure's HTML describes the graph, current poster and complete sequence. Render the transcript and outcomes expanded before enhancement. After enhancement, show one persistent compact strip with caption, step position, playback and Previous/Next. Keep named step buttons visible beside the timeline. Place the summary, transfers and transcript inside one Walkthrough disclosure. Pause on opening. Restore the current reader preference after print. Keep the transcript open for reduced motion and no scripts. Include a server-rendered compact summary of the poster’s waiting nodes, their groups and relevant owners even when no transfer is active. Update it at settlement and selection. Show the active transfer summary inside the visible area on tall embeds. Give automatic caption changes no live region.

### Reuse the shared clock where it fits

Use `createPlaybackGate` from `@steamfield/ui/playback` behind the player boundary for 009. The [experiment](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md) exercised a pinned local source entry. Verify an installable package with no required framework imports in 010. Use manual startup, `reducedPolicy: "hold"`, zero leave grace and a visible caption sentinel. Relay owns the poster, selection, loop and reader intent. Only the Relay controller leaves the mount boundary.

Advance at most 100 ms per visible frame at normal speed. A 250 ms stall therefore advances the illustration by 100 ms. This keeps a slow frame from skipping most of a 700 ms delivery. Do not accumulate catch-up time. Explicit seeks still land exactly. Hidden periods contribute zero, and the first resumed frame establishes a fresh baseline. Invalidate the mount generation before unsubscribing and destroying the gate. A retained raw handle can still invoke a frame callback on seek. Guard both commands and callbacks against stale generations, including after remount.

| Transition | Required action |
| --- | --- |
| Mount | Validate version and DOM targets before mutating. Show the numbered preview with “Play from start” and a separate unstarted clock at zero. Reject duplicate mounts. For a static graph return success with no controller and leave the figure untouched. |
| Play or autoplay | The initial play action starts at zero unless the reader has already selected a step or paused playback. A prior selection takes precedence even before first Play. Continue from settlement after selection and from the frozen instant after pause. Autoplay is eligible once, only when visible and motion is allowed. Explicit interaction cancels pending autoplay. |
| Pause or hide | Manual pause persists. Offscreen and hidden-tab suspension keep the prior intent. Resume only when all gates allow. Use a visibility sentinel that works for a tall figure. |
| Play one step | A named step, Previous or Next cancels the current run. Sample the requested start directly and run the normal clock with a stop at the last arrival. Clamp an overshooting tick to that boundary. Let the arrival accent finish without advancing story time. Repeated selection starts the same step again. Under reduced motion use direct outcome inspection. |
| Inspect | Keep programmatic `select(stepId)` deterministic for hosts that request a still. Pause at settlement. Delivery inspection and scrubbing pause at the requested time. Clear the one-step stop on seek, Pause, Continue, Replay, teardown and replacement. Preserve focus. |
| Reduced motion | Start on poster. On a live change, explicitly pause the gate even if it has already suspended motion, settle the active step and clear automatic intent, including pending loops. If unstarted, retain poster. Allow instant inspection. Restoring motion leaves the player paused. |
| End or replay | At end hold the final frame. For a loop use a clock duration extended by 3000 ms, clamping story time. Only restart when still eligible. Replay resets to zero. Never schedule an independent restart timeout. |
| Replace or destroy | Stop the clock, detach observers, events and subscriptions, invalidate queued callbacks, restore the original static DOM and clear the mount record. A replacement may mount only after cleanup. |

For an author preview, identify each compilation by a monotonically increasing revision. Ignore stale results, including late errors. Keep the previous valid figure paused and marked stale on invalid input. Swap a valid replacement atomically. Site builds must fail on invalid marked diagrams or, with `plain: true`, malformed selected plain graphs so stale explanations cannot be published.

### Keep source inert

Treat source, host options and embedded data as untrusted inputs. Validate the [documented limits](Language.md) before expensive work. Strip supported formatting tags from labels. Never evaluate expressions or insert authored HTML, inline handlers, CSS, raw SVG or external asset references into the drawing. Construct only known SVG elements, escape each text and attribute context, and map IDs to generated identifiers. Use literal text for DOM updates.

Serialize prepared data as inert, escaped JSON with a schema version, separate from executable scripts. Validate it again at mount, including finite coordinates, bounds, references and supported enums. Ship external CSS and an optional module, with no inline script requirement. A Markdown adapter must preserve the host's sanitization boundary. Test the real pipeline with unrelated raw HTML disabled. On incompatible data or a missing target, preserve the poster and report `E_PAYLOAD`. Use `E_LIFECYCLE` for invalid controller use and `E_RUNTIME` for unexpected failures. Never log source text by default.

## Proposed engineering checks

| Concern | Initial target and method |
| --- | --- |
| Stability | Same inputs, pinned versions and instance ID produce the same serialized geometry and SVG in repeated server builds. Compare browser and server text bounds. |
| Author feedback | Warm compile plus both layouts under 250 ms at p95 on the three fixtures across 30 runs each. Report cold start separately with machine and tool versions. |
| Reader cost | Browser enhancement entry under 37 KiB gzip including the clock, excluding figure data and CSS. What plays a sequence is under 13 KiB more, a state story under 9 KiB and a plan under 8 KiB. Each loads only on a page that has one. Charts need no additional script. Report payload size separately. No compiler or layout code on a precompiled page. |
| Motion | At 60 Hz target p95 scripting and drawing updates below 8 ms on a recorded reference laptop. Sample ten full runs with two figures. No frame callbacks after suspension or destroy. |
| Fidelity | Check actual sizes in Chromium, Firefox and WebKit at 320, 360, 720 and 1120 px, both modes and 200% zoom. Include no scripts, failed enhancement, live motion changes and print. |

Budgets are hypotheses for the first prototype. Record measurements and a decision for each miss. A faster render cannot excuse a wrong state, inaccessible explanation or unreadable label.
