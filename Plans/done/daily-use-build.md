# Plan: building daily use

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 25 December 2026. Timebox: none. Landing branch: deliver/daily-use.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs` for the library, the extension and the web app, and `npm --prefix apps/cli test -- <file>` through rr for the command (see Runner). Typecheck: `npm run check` and `npm --prefix apps/cli run typecheck`.
Runner: `rr` on the `prod` host for tests. Builds, typechecks and lint run locally. The command's unit tests: `rr run "npm run build:cli && npm --prefix apps/cli test -- <file>"`.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.

Where this stands: done. All four phases are built, reviewed and merged to `main`, 25 December 2026. Drawing in VS Code's own Markdown preview came after, on its own branch. The [log](#log) has what happened.

## Spec

Build items 2, 3 and 4 of [daily use](../daily-use.md), prepare 0.2.0, and run the part of the [launch check](../roadmap.md#launch-check) that needs no person. The readers are developers and coding agents who keep Mermaid in Markdown.

In scope, approved by the owner on 25 December 2026:

- The command and the MCP tools read unmarked fences of the eleven types.
- `relay check` takes files, folders and globs.
- Long names, formatting tags and line breaks in labels draw.
- `relay preview` opens a local file in the browser, follows it, and saves to it.
- The extension installs in Cursor, reports problems without a preview, completes and explains commands, highlights fences and has snippets.
- 0.2.0 is ready to tag. Docs say `npx -y @steamfield/relay`.
- Lanes are written by Codex Astra. Reviews are by Claude Opus, so nobody reviews their own code.

Out of scope, because it needs the owner's accounts or comes after the line: publishing to npm or a store, pushing, the pull request action, accounts, saved diagrams, real phones, a screen reader, Slack and Gmail links, Claude Desktop, the Cloudflare settings.

Assumptions the owner can override:

- A problem in an unmarked fence is a warning, so it fails `check` only with `--strict`. A marked fence still fails.
- The name of a flowchart part and a sequence message can have 300 characters, with a warning over 80. Every other text keeps its limit. Participants stay at 80, because a caption repeats both names for each message.
- A formatting tag such as `<i>` is dropped and its words stay, as Markdown marks already are. A word in angle brackets that isn't HTML, such as `<JWT>`, is shown as written.
- The extension's publisher is `steamfield`, and it needs VS Code 1.128, which is what the owner's Cursor is built on. We can test that version and no older one.
- `relay preview` copies a reference to the view on screen, not to a single part.

Error model:

- Library functions return `Result`. With `plain: 'warn'`, every problem in a fence without any `%%@` line is a warning, whichever stage finds it: `asAdvice` in `src/markdown/advice.ts` is the one place that decides. Such fences have a limit of 50 of their own. After it, one warning says the rest were left out.
- A document whose only diagram is an unmarked fence Relay can't draw is `valid`, with the warning. A document with no diagram at all still isn't.
- `relay check` with one file keeps its output, JSON and exit codes. With more, a path that doesn't exist fails the whole run with exit 2 before anything is checked. An empty file counts as a file without diagrams. A file that can't be read as text, or is over 2 MiB, is listed with the reason, the rest are checked, and the run exits 1.
- `relay preview` exits 2 with a sentence and a repair when the file can't be read, the port is taken or the page isn't built. While it runs, a failed save is shown in the page and never loses the text in the editor. A save onto a file that changed is refused, and the page offers both versions.
- The extension never shows a popup for a problem in the document. If its compiler stops, that is reported once.

## Contracts (scaffold commit)

    src/publish/options.ts               `plain?: boolean | 'warn'` (done in the scaffold)
    src/markdown/document.ts             mode 'warn', `Document.mode`, `Block.lenient` (done in the scaffold)
    src/markdown/advice.ts               turns the problems of an ordinary fence into warnings (done in the scaffold)
    src/author/summary.ts                `checkMarkdown(markdown, column, { plain })` (done in the scaffold)
    src/link/index.ts                    leaves out a lenient fence that failed (done in the scaffold)
    src/source/mermaid/tags.ts           which HTML tags in a label only format it; pure (phase 1, lane b)
    apps/cli/src/services/finder.ts      turns files, folders and globs into a sorted list of Markdown files (phase 1, lane a)
    apps/cli/src/core/check-many.ts      checks several files and words the result (phase 1, lane a)

    src/author/commands.ts               each %%@ command: its form, one sentence, the types it works in; data only
    src/author/complete.ts               what can be typed at an offset; pure
    src/author/explain.ts                what the command at an offset does; pure
    src/author/cursor.ts                 finds the fence, the view, the command and the argument at an offset; pure
    apps/vscode/src/problems.mjs         reports problems for open Markdown files, with or without a preview
    apps/vscode/src/language.mjs         completion and hover providers, over the worker
    apps/vscode/syntaxes/relay.json      highlights Mermaid and %%@ lines inside a fence
    apps/vscode/snippets/relay.json      three snippets

    apps/cli/src/preview/protocol.ts     the types the server and the page share
    apps/cli/src/preview/files.ts        reads, watches and saves the files preview was started with
    apps/cli/src/preview/access.ts       whether a request may be answered; pure
    apps/cli/src/preview/server.ts       HTTP: the page, the files, a stream of changes
    apps/cli/src/core/preview.ts         `relay preview`: starts the server and opens the page
    apps/cli/src/commands/preview.ts     flags and help
    apps/web/local/index.html            the page
    apps/web/local/app.mjs               wires the page
    apps/web/local/connection.mjs        talks to the server
    apps/web/local/document.mjs          one open file: what is saved, what changed, who wins
    scripts/web/local.mjs                bundles the page into dist/preview/

`src/author` stays free of the DOM. The extension and the page get language facts from the library, never from a list of their own.

The preview's protocol, version 1. All under `/api/`, all with `Authorization: Bearer <token>`:

    GET  /api/files                 { files: { id: string, name: string }[] }   names are relative to where it was started
    GET  /api/files/<id>            { id, name, markdown, revision }
    PUT  /api/files/<id>            body { markdown, base }   200 { revision } | 409 { markdown, revision }
    GET  /api/changes               newline-delimited JSON: { id, revision } for each change on disk, { alive: true } every 15 s,
                                    { id, unavailable: { message, repair } } when a file is gone or can't be read
    any failure                     { error: { message, repair } } with 400, 401, 403, 404, 409, 413 or 500

`revision` is the SHA-256 of the file's bytes. Editors often save by replacing the file, so it counts as gone only after 500 ms without it. A save to a file that is gone answers 404 and creates nothing, and the page keeps the text and offers to copy it. A page whose stream drops connects again and reads its file again. The page's address is `http://127.0.0.1:<port>/#preview/<token>`; the token stays after the `#`, so it never reaches a log. The server answers only `Host: 127.0.0.1:<port>` or `localhost:<port>`, and refuses a request with another `Origin`.

## Phases

### Phase 1: ordinary Mermaid, in many files (MVP)

Demo: `node dist/cli/relay.js check <another repository>/docs <another repository>/plans`
Scaffold: 4f5c75a20f2d4414e392f010173d917684de30cb
Tag: daily-use-build-phase-1
Test cases:

- One file with only unmarked fences lists its diagrams and exits 0.
- A syntax error, an unsupported form and a layout that doesn't fit, each in an unmarked fence, are warnings: exit 0, and 1 with `--strict`. The same errors in a marked fence exit 1.
- A `%%@` command without a marker is still an error, because its author meant Relay.
- `journey` and other types Relay doesn't draw are left alone without a warning.
- One file with a marked fence gives byte for byte what it gave before, with and without `--json`.
- Two files, a folder, a nested folder, a quoted glob, and a mix that names one file twice. Order is by path, each file once.
- A folder skips `node_modules`, hidden folders and links to folders. A file named outright is read whatever its ending.
- Many files: only files with something to say are listed, then one line of totals. No diagram in any of them exits 1.
- A missing path exits 2. A folder without Markdown exits 2 and says so. A file that isn't UTF-8 among good ones is listed, and the run exits 1.
- `-` works alone and is refused with other paths.
- `sheet`, `rename`, `link`, `open` and the four MCP tools work on an unmarked fence.
- A link leaves out unmarked fences that can't be drawn.
- The name of a flowchart part with 81 to 300 characters draws inside its part on a desktop and a phone page, with a `W_LONG` warning. 301 is `E_LIMIT`.
- The same for a sequence message.
- A part with a name of 300 characters that holds a diagram: the view inside has that name as its title, and the page can be written and read back.
- A Gantt task that changes a part with a name of 300 characters is written and read back.
- Six parallel messages of 300 characters each: their caption is written and read back.
- `<i>`, `<b>`, `<code>`, `<small>` and the other formatting tags are dropped, closed or not. `<JWT>` shows as `<JWT>`. `<a href>`, `<img>`, `<script>`, `<ul>` and `<div>` are still refused.
- A written `\n` and a real line break in a quoted name start a new line.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/commands/, apps/cli/src/core/, apps/cli/src/services/, apps/cli/src/mcp/, apps/cli/src/guide/, apps/cli/src/errors.ts, apps/cli/tests/, apps/cli/e2e/ | contracts, apps/cli/src/services/source.ts, apps/cli/src/core/check.ts | | astra | merged | deliver/daily-use-1a | `rr cli` passes |
| b | M | src/source/mermaid/, src/payload/, src/layout/, src/render/, src/story/, src/source/notices.ts, tests/source.test.mjs, tests/gantt-payload.test.mjs, tests/sequence-payload.test.mjs, tests/sequence-layout.test.mjs, tests/wrapped-text.test.mjs, tests/long-names.test.mjs, tests/label-tags.test.mjs, tests/mermaid.test.mjs, tests/sequence-source.test.mjs, tests/state-source.test.mjs, tests/er-source.test.mjs, tests/class-source.test.mjs | contracts, src/source/mermaid/labels.ts, src/layout/measure.mjs | | astra | merged | deliver/daily-use-1b | the new tests and every source test pass |

#### Lane a brief: the command

- Goal: every command and MCP tool works on ordinary Mermaid, and `check` takes many files.
- Interface: `Finder` in `services/finder.ts`, an Effect service like `Source`, with `find(paths: readonly string[]): Effect<string[], InputError>`. `checkMany` in `core/check-many.ts`. `commands/check.ts` takes one or more `<path>` arguments; when they come to exactly one file named outright, `core/check.ts` runs as today.
- Behavior:
  - Every call that prepares, checks or compiles a document passes `plain: 'warn'`, or `mode: 'warn'` for `compileDocument`. `checkMarkdown(markdown, width, { plain: 'warn' })` takes it as its third argument.
  - A folder is searched for `.md` and `.markdown`, whatever the case. Skip `node_modules`, names that start with a dot, and links to folders. Globs use `glob` from `node:fs/promises`, with the same skips. Paths print as the person would type them, relative to the working folder, with `/`.
  - An argument that names an existing file or folder is never read as a glob, so `docs/[old].md` works.
  - Text for many files: `describe(name, summary)` for each file that has an error or a warning, a blank line between, then `<n> files, <n> diagrams, <n> errors, <n> warnings.`, with singular words where the count is one. Files without a diagram are counted in the total and not listed. A file that couldn't be read prints `<name>: <message> <repair>`.
  - JSON for many files: `{ ok: true, version: 1, valid, files: [{ file, ...summary } | { file, error: { message, repair, diagnostic? } }], totals: { files, diagrams, errors, warnings } }`, with every file.
  - Read and check one file at a time, so a large folder doesn't fill the memory.
  - `link` says in a note how many fences it left out: `Left out 1 diagram that Relay can’t draw.`
  - The words "Use a mermaid fence with %%@relay 1" and "Add %%@relay 1 to a mermaid fence." leave the command, the MCP descriptions and errors where a marker is no longer needed.
  - The skill says a marker is needed only for steps, names and other `%%@` lines. Its step 2 says to fix every error and warning in the diagrams you wrote or changed. Commands in it are `npx -y @steamfield/relay …`.
- Entry points: `core/check`, `core/sheet`, `core/link` (link and open), `core/rename`, `core/playground.linkTo`, `mcp/server` (check), `mcp/draw`, `mcp/rename`. All must select the same fences.
- Invalid inputs: no path, `-` with others, a missing path, an unreadable folder, a glob that matches nothing, a pattern with bad syntax, a file that vanishes between finding and reading, a file over 2 MiB.
- Mutations: `rename` still compiles with `marker`; a file named twice is checked twice; a link to a parent folder is followed; an unreadable file ends the run.
- Out of scope: watching, caching, parallel checks, a config file, `.gitignore`, `sheet` for many files, docs in `docs/`.
- Done when: `rr cli` passes.

#### Lane b brief: names people already wrote

- Goal: Relay draws the labels that ordinary Mermaid files have, and nothing is cut off or covered.
- Interface: `readLines`, `readName` and `readText` keep their signatures. `tags.ts` exports `withoutFormatting(text: string): string | undefined`, which drops formatting tags, keeps `<Word>` that isn't an HTML element, and returns `undefined` at a tag Relay refuses. One constant for each limit, with the payload's validators taking the same one.
- Behavior:
  - 300 characters for the name of a flowchart part and for a sequence message. Over 80, one `W_LONG` for each diagram, at the first such text, that says how many there are and suggests moving detail into a subtitle or the text around the diagram.
  - Text derived from those grows with them: the title of the view inside a long-named part (`src/markdown/views.mjs`, `oneLine(target.label)`), the names a plan carries (`src/payload/plan-data.ts`), and the made caption of a sequence step (`madeCaption` in `src/payload/limits.ts`: six messages in a row of 80 + 80 + 300 characters and the words between them). Titles the author writes keep their limit of 80 in the source.
  - Text on flowchart, state, ER and class links, participants, states, tables, classes, titles, groups, rows and pictures keeps its limit.
  - Formatting tags: b, strong, i, em, u, s, del, ins, mark, small, big, sub, sup, code, kbd, samp, var, tt, span, font, center. Attributes on them are dropped too. Case doesn't matter.
  - Tags are read before entities, so `&lt;b&gt;` still shows as `<b>`.
  - A real line break and a written `\n` in a name count as `<br/>`. In text that has to stay on one line, such as a group's title, they are refused as today.
  - The text for screen readers, the transcript and the explanation have the whole name.
- Entry points: every caller of `readLines`, `readText`, `readName`, `readLabel` and `sequenceLabel`; `flowchart.ts` has its own title check; `shapes.ts` reads labels from `@{ label }`; `src/payload/` repeats the limits in `scene.ts`, `state-scene.ts`, `tables-scene.ts`, `sequence-scene.ts` and `geometry.ts`; `limits.ts` has `labelLines`, which follows from the longest message; `src/payload/views.ts` checks the titles in the index; `src/payload/plan-data.ts` checks names in a plan; `src/layout/input.ts` checks names and messages again before layout, at two places.
- Invalid inputs: 301 characters; only tags and blanks; `<`, `a < b`, `<3`, `<<choice>>`; an unclosed `<script`; a tag split over a line; a surrogate pair at the limit.
- Mutations: the payload still stops at 80; a phone layout cuts the last line; `<JWT>` is dropped; `W_LONG` for each part.
- Decisions: don't move anything in a drawing whose names are 80 characters or fewer. Compare geometry before and after for every document in `Examples/`.
- Out of scope: bold or italic in the drawing, links or images in labels, pictures, the 100-link limit.
- Done when: the corpus count is 146 of the 149 diagrams Mermaid 13 accepts (the lead measures it), and `rr t` passes for the owned tests, `tests/layout.test.mjs`, `tests/payload.test.mjs`, `tests/architecture.test.mjs` and every `tests/*-source*.test.mjs`.

### Phase 2: the editor

Demo: `node apps/vscode/build.mjs`, then install the file it prints in Cursor and open a Markdown file.
Depends on: phase 1
Scaffold: b7522e8cdd52c95782b87d37dba042c770915a9b
Tag: daily-use-build-phase-2
Test cases:

- A Markdown file with a broken marked fence shows an error in Problems without the preview. A broken ordinary fence shows a warning.
- Fixing it clears the problem. Closing the file clears its problems, unless the side preview still follows it. Two open files keep their own problems.
- Opening, moving and closing the preview leaves the problems of every open file in place, without a double.
- A file without a `mermaid` fence starts no worker. A document from Git's side of a diff, or over 2 MiB, isn't checked.
- Typing quickly checks the last text only, and a slow answer for older text is dropped.
- A Quick Fix works without the preview.
- A worker that stops is reported once, and the next edit checks again.
- After `%%@` every command this diagram type takes is offered, and none it refuses. In a sequence there is no `send`, in an ER diagram no `step`.
- `%%@send ` offers parts with links, and after `->` only parts linked to the sender. `%%@state api ` offers the five states. `%%@kind api ` offers the seven kinds. `%%@poster ` offers step IDs. `%%@same api ` and `%%@changes task ` offer paths.
- An ID with a dot, a space or a quote is written so that Relay reads it back.
- Completion works on an unfinished line, in a view inside a part, in a quote or a list, with CRLF, and next to another broken line.
- Nothing is offered in prose, in a graph line, inside quoted text, or in a fence of another language.
- Hovering a command shows its form and one sentence. Hovering anything else shows nothing.
- `%%@step`, IDs, quoted text, arrows and Mermaid's comments each get a scope inside a `mermaid` fence with backticks or tildes, indented or in a list, and nothing changes outside it. The fence's end ends it.
- Each snippet, inserted into an empty file, is checked by Relay without a warning.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/vscode/src/problems.mjs, apps/vscode/src/host.mjs, apps/vscode/src/worker.mjs, apps/vscode/src/compiler.mjs, tests/vscode-problems.test.mjs, tests/vscode.test.mjs, tests/vscode-editor.mjs | contracts | | astra | merged | deliver/daily-use-2a | `rr t` passes for the owned tests |
| b | M | src/author/commands.ts, src/author/complete.ts, src/author/explain.ts, src/author/cursor.ts, apps/vscode/src/language.mjs, tests/complete.test.mjs, tests/vscode-language.test.mjs | contracts, src/source/commands.mjs, src/author/mentions.ts | | astra | merged | deliver/daily-use-2b | `rr t` passes for the owned tests |
| c | S | apps/vscode/syntaxes/, apps/vscode/snippets/, tests/vscode-grammar.test.mjs | contracts, Language.md | | astra | merged | deliver/daily-use-2c | `rr t` passes for the owned test |

The scaffold holds what makes the extension load: `apps/vscode/package.json` (publisher `steamfield`, engine `^1.128.0`, `onLanguage:markdown`, the grammar and the snippets), `apps/vscode/build.mjs`, the `complete` and `explain` jobs in the worker, the registration of `languageFeatures` in the host, the exports of `@steamfield/relay/author`, `tests/candidate/consumer.test.mjs`, the publisher and engine in `scripts/candidate/desktop/`, and three dev dependencies for the grammar tests.

#### Lane a brief: problems without a preview

- Goal: Problems lists what's wrong in every open Markdown file with diagrams, whether or not the preview is open.
- Interface: `problems.mjs` exports `problems(context, notice)`, which returns `{ findingsFor(document), dispose }` and owns the one diagnostic collection. The host starts it and the preview no longer writes diagnostics. A new worker job `problems` returns `{ findings }` from `prepareDocument(text, { plain: 'warn', width })`. The preview, the sheet, the part and the rename jobs read with `plain: 'warn'` or `mode: 'warn'` too, so all agree.
- Behavior: check on activation for files already open, on open, 300 ms after the last edit, and when `relay.columnWidth` changes. Schemes `file` and `untitled` only. One worker, one document at a time, the active editor's first. An edit to a document that waits replaces its request. A problem about `relay.colors` isn't about the document, so it stays in the preview.
- Entry points: the preview's `compile`, `refresh` and dispose all touch the collection today; Quick Fix and `relay.applyRepair` take findings from the preview's result.
- Invalid inputs: an empty file, a file closed while it is checked, a language changed from or to Markdown, a worker that exits.
- Mutations: the preview's dispose clears every problem; an answer for an older version is shown; a closed file keeps its problems.
- Decisions: move the fake editor from `tests/vscode.test.mjs` to `tests/vscode-editor.mjs` so lane b's test can grow its own small one without a conflict. Don't change what existing tests assert, except where an ordinary fence's error is now a warning.
- Out of scope: problems for files that aren't open, a setting to turn it off, a status bar.

#### Lane b brief: completion and hover

- Goal: someone who has never read the docs can write a story from the editor's suggestions.
- Interface: `completionsAt(markdown, offset): Completion[]` and `explainAt(markdown, offset): Explanation | undefined`, as typed in the scaffold. `cursor.ts` finds the fence, the view, the command and the argument at an offset, even when that line is unfinished. `language.mjs` registers the providers over a `compiler()` of its own, with `%`, `@`, space, `"` and `.` as trigger characters, and answers `undefined` outside a diagram before it starts a worker.
- Behavior:
  - To read a diagram whose current line is unfinished, blank that line with spaces and compile. If that fails, blank every `%%@` line but the marker and the view. If the graph itself is broken, offer commands and fixed values only.
  - The command table comes with a test that takes the list of commands the parser accepts for each type and compares it with the table, by compiling one document for each pair.
  - Fixed values (states, kinds, `attention`, `blocked`) come from `src/source/arguments.mjs`; export them there if needed and say so in the report, as that file isn't yours: two lines are allowed.
  - `detail` is the part's visible name on one line.
- Entry points: flowchart, sequence, state, ER, class, Gantt, the five pictures; a view inside a part (`mermaid x {`) and a view in a fence of its own (`%%@view shop.orders`); a neighbor with `%%@same`.
- Invalid inputs: an offset outside the text, in the middle of a surrogate pair, in an unclosed fence, in a fence over 32 KiB; Markdown with a lone surrogate.
- Mutations: parts of another view are offered; a quoted ID is inserted bare; `send` offers parts without a link; the completion replaces text after the cursor.
- Out of scope: completion of Mermaid's own syntax, snippets, docs links, fuzzy ranking (the editor does it).

#### Lane c brief: highlighting and snippets

- Goal: a `mermaid` fence in Markdown is colored, and three snippets start a diagram.
- Interface: `syntaxes/relay.json` is injected into `text.html.markdown`, as the manifest in the scaffold says. `snippets/relay.json` has "Relay flowchart with steps" (`relay-flow`), "Relay sequence" (`relay-sequence`) and "Relay diagram inside a part" (`relay-inside`).
- Behavior: use the standard scope names themes know: `comment.line`, `keyword.control`, `string.quoted.double`, `entity.name`, `keyword.operator`, `constant.numeric`. A `%%@` line isn't a comment. Its command name is a keyword. The grammar covers headers, `subgraph` and `end`, arrows with IDs and text, brackets, `classDef` and `style`, and the words that open a line in the other types. When unsure, leave the text without a scope.
- Tests: load the real Markdown grammar from `@shikijs/langs` with `vscode-textmate` and `vscode-oniguruma`, inject ours, and assert tokens. Assert once that the same fence without the injection has none of our scopes.
- Mutations: a longer fence closes at a shorter one; the grammar runs on after the fence; `%%@step` is a comment.
- Out of scope: a language of its own for `.mmd` files, semantic tokens, colors.

### Phase 3: `relay preview`

Demo: `node dist/cli/relay.js preview Examples/shop.md`
Depends on: phase 1
Scaffold: b7522e8cdd52c95782b87d37dba042c770915a9b
Tag: daily-use-build-phase-3
Test cases:

- One file, several, a folder and a pattern open the page with those files. A folder lists only the files with diagrams. None is exit 2.
- The command prints the address, opens the browser unless `--no-open`, and runs until Ctrl-C, which ends it with exit 0 and closes every connection. `--json` prints one line with the address. `--port` picks the port, and a taken one is exit 2.
- Without a token, with a wrong token, with another `Host` and from another `Origin`, nothing is given and nothing is written.
- An ID that isn't in the list, a path with `..`, and a link that now points elsewhere are refused.
- A save keeps CRLF, a byte order mark, the file's permissions and a link's target.
- A save with an old `base` answers 409 with the text on disk and writes nothing. Two saves at once: one wins, the other gets 409.
- A file replaced by a rename, as editors do, is one change. A deleted file is reported as gone after 500 ms, and as changed when it comes back.
- The page follows a change on disk, and keeps the open view, the step and the scroll position.
- Unsaved edits and a change on disk: the page shows both choices and does nothing until one is chosen. Each choice does what it says.
- A save that fails says why, and the text stays. The tab warns before it closes with unsaved edits.
- A dropped connection says so and comes back by itself, and changes in between aren't lost.
- **Copy reference** copies `docs/refunds.md:14 shop.orders`.
- Playground on the site behaves and looks as before.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/preview/, apps/cli/src/core/preview.ts, apps/cli/src/commands/preview.ts, apps/cli/src/cli.ts, apps/cli/src/bin.ts, apps/cli/src/runtime.ts, apps/cli/src/errors.ts, apps/cli/src/services/host.ts, apps/cli/src/platform/, apps/cli/tests/, apps/cli/e2e/ | contracts, apps/cli/src/services/files.ts, apps/cli/src/core/mcp.ts | | astra | merged | deliver/daily-use-3a | `rr cli` passes |
| b | M | apps/web/local/, apps/web/playground/, scripts/web/, apps/cli/build.mjs, tests/preview-page.test.mjs, tests/playground.test.mjs | contracts, apps/web/app.mjs, scripts/web/build.mjs | | astra | merged | deliver/daily-use-3b | `rr t` passes for the owned tests and every `tests/playground*.test.mjs` |

The scaffold holds only `apps/cli/src/preview/protocol.ts`. The protocol settles everything the lanes share: lane a tests against a folder with a small page of its own, and lane b against a small server of its own that speaks the protocol.

#### Lane a brief: the server

- Goal: `relay preview <paths…>` serves a page and the files on this computer, safely, until it is stopped.
- Interface: `commands/preview.ts` takes the paths, `--port` and `--no-open`. `preview/files.ts` has the list, the reads, the saves and the watching. `preview/server.ts` has the HTTP and nothing about disks. `preview/access.ts` decides whether a request may be answered; pure. `Host` gets `previewPage`, the folder with the page (`dist/preview` beside the command).
- Behavior:
  - Listen on `127.0.0.1` only, on a free port unless one is given. The token is 32 random bytes in base64url, compared in constant time.
  - The page's own files need no token, and are only the files in that folder, with their types, `no-store`, `nosniff`, `Referrer-Policy: no-referrer` and `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  - The real path of each file is fixed at the start. Every read and save checks that the name still leads there.
  - A save goes through `replaceFile`, which writes a copy and moves it into place. Saves to one file run one at a time.
  - Watch the folder of each file, not the file, because a replaced file ends a watch on it. Compare the hash, so a touch isn't a change. A save is sent to every open page, and the page that made it already has that revision.
  - A body over 2 MiB is refused before it's read to the end. A save that isn't well-formed text is 400.
  - A folder is searched once, at the start. The Finder from phase 1 does it. It gives a pipe back as a file, and preview refuses anything that isn't a regular file.
- Invalid inputs: `-`, no path, over 200 files, a method the address doesn't take, a body that isn't JSON, extra fields, a client that leaves in the middle of a stream.
- Mutations: the `Host` check is dropped; the token is compared by its start; a save skips the check of `base`; a link swapped after the start is followed.
- Out of scope: HTTPS, other machines, new files, deleting, live updates of the file list, writing outside the list.
- Review: `lane`, because it writes to the person's files and guards them against other pages.

#### Lane b brief: the page

- Goal: Playground on a local file: it follows the file, and saves to it.
- Interface: `mountPlayground` gets options for a host that owns the text: a **Save** button with its state in place of the download, `replace(markdown)` that keeps the view, the step, the scroll and the cursor's line, `text()`, and `markSaved()`. Without them it behaves exactly as today. `local/connection.mjs` speaks the protocol. `local/document.mjs` decides what a change on disk means, given what is saved, edited and on disk; pure and tested without a browser. `local/app.mjs` wires the page. `scripts/web/local.mjs` exports `buildLocalPage({ output })`, which returns the bundle's inputs, and `apps/cli/build.mjs` calls it for `dist/preview/` and adds its inputs to `.qa/cli-inputs.json`.
- Behavior:
  - The token is read from the address and kept in memory, and stays in the address so a reload works. Without a token the page says to run `relay preview` again.
  - The header has the file's name, or a menu when there are several, the theme button and nothing that leads off the page. Switching with unsaved edits asks first.
  - Ctrl-S or Cmd-S saves.
  - When the file changed under unsaved edits, a bar says "This file changed on disk." with **Keep mine** and **Take the file's**. Keep mine makes the disk's revision the new base, so the next save replaces it. Until then Save is off.
  - Text identical to what is on disk is never a conflict.
  - **Copy reference** sits beside the other copy buttons: the file's name, the line of the view's own source, and its path. Without a path of its own, only the file and the line.
  - Follow DESIGN.md. No borders on a single side, no left bars, no dividers.
- Size: the package is 1.0 MB packed. Leave the examples, Read and the embed out of the bundle, and share chunks between the page and its worker where esbuild can. Report the packed size of `dist/preview` with `npm pack --dry-run`; 1.2 MB is the most.
- Invalid inputs: a 401 after the command was restarted, an answer that isn't JSON, a file with only CR line ends, an empty file.
- Mutations: a change on disk replaces unsaved edits; a failed save marks the text as saved; `replace` resets the step.
- Out of scope: editing on a phone, several files side by side, a reference to a single part, the hosted Playground's CSP or looks.

### Phase 4: ready to tag

Demo: `npm run candidate && npm run candidate:check`
Depends on: phase 2, phase 3
Scaffold: 4dd3f6120d40644d1a58e35515058c625eae234a
Tag: daily-use-build-phase-4
Test cases:

- Every command in the docs starts with `npx -y @steamfield/relay`, runs as written, and prints what the docs show.
- The docs name every command, option, extension feature and limit that exists, and none that doesn't.
- Every diagram and link in the docs works, as `tests/docs.test.mjs` checks.
- In Firefox and WebKit, Playground draws, plays a step, copies its Markdown and its link, and downloads the drawing and the Markdown.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, Language.md, README.md, Apps.md, Product.md, Architecture.md, CHANGELOG.md, apps/vscode/README.md, apps/cli/README.md, tests/docs.test.mjs, tests/docs-regressions.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs | contracts | | astra | merged | deliver/daily-use-4a | `rr t` passes for the owned tests |
| b | S | tests/browsers.test.mjs | contracts, tests/playground-link.test.mjs, tests/playground.test.mjs | | astra | merged | deliver/daily-use-4b | `rr t` passes for the owned test |
| c | M | apps/vscode/src/, apps/vscode/package.json, tests/vscode.test.mjs, tests/vscode-problems.test.mjs, tests/vscode-editor.mjs, tests/vscode-preview.test.mjs | apps/vscode/build.mjs, tests/vscode-language.test.mjs | | astra | merged | deliver/daily-use-4c | `rr t tests/vscode.test.mjs tests/vscode-problems.test.mjs tests/vscode-language.test.mjs tests/vscode-preview.test.mjs` passes |

The version number, `AGENTS.md`, `tracker.md` and `roadmap.md` are changed inline when the phase lands.

#### Lane a brief: the docs

- Goal: someone who has never installed Relay can check, preview and fix the diagrams in any repository from the docs, and a coding agent can too.
- Behavior:
  - `docs/command.md` starts with `npx -y @steamfield/relay check <file>` and needs no install. It covers ordinary Mermaid without a marker, several files, folders and patterns, what an exit code means, `--strict` for CI, and `relay preview` with saving, the choice when a file changed on disk, and what it lets no other page do.
  - `docs/agents.md`: the skill and the MCP settings use `npx -y @steamfield/relay …`, with `node` and a path as the alternative for an app that can't find `npx`. It says that a marker is needed only for steps, names and other `%%@` lines.
  - `docs/vscode.md`: problems without the preview, completion, hover, highlighting, snippets, and how to install the file in Cursor. Seeing the drawing is what the extension is for, so it comes first and gets the most room: how to open the preview from the editor and from the Explorer's menu, that it stays up while an agent edits, and that it follows the file on disk. Lane c's brief is the spec for that. It isn't in a store yet, so don't say that it is.
  - `docs/limits.md`: 300 characters for the name of a flowchart part and for a sequence message, 80 for the rest, and 50 ordinary fences.
  - `Language.md` where it describes names and link text, HTML in labels, and blocks without a marker. It owns the syntax, so it's exact.
  - `Apps.md`, `Product.md`, `Architecture.md`: only sentences that are now wrong or missing, such as the modules in the contracts above.
  - `CHANGELOG.md`: a section `## 0.2.0` for people who use Relay, not for its authors. 0.1.0 stays as it is. Relay's own drawing of pies, XY charts, mindmaps, timelines and Git graphs came after the tag `v0.1.0`; check with `git log v0.1.0..HEAD` what else did.
- Voice: `docs/` is read by people who don't know Relay. Plain words, short sentences, what to type and what they then see. Outputs are pasted from a real run.
- Invalid claims to avoid: that a store has the extension, that phones or screen readers were tested, that 0.2.0 is published.
- Mutations: a command in the docs with a misspelled option; a changed line in a pasted output.
- Out of scope: new pages, the landing page, pictures.

#### Lane b brief: Playground in Firefox and WebKit

- Goal: a test for each engine that a person's first minutes in Playground work: it draws, plays, copies and downloads.
- Behavior: `tests/browsers.test.mjs` runs in Firefox and WebKit as `tests/playground-link.test.mjs` does, with the same rule for an engine that isn't installed. Assert what a person gets: the text pasted into a field, the diagram a copied link opens, and the content of the downloaded files. Neither engine takes Playwright's clipboard permissions, so paste for real where the engine allows it, and say in the report where it doesn't.
- A failure in the product is a finding, not a reason to weaken the test. Report it with the engine, the step and the error.
- Mutations: the Markdown button copies nothing; the SVG download is empty.
- Out of scope: phones, screen readers, Chromium.

#### Lane c brief: the preview stays on screen while an agent works

- Goal: a person watches a diagram in VS Code or Cursor while an agent edits files. Seeing the drawing is the most important thing the extension does. Today the side preview goes blank when the person focuses a file that isn't Markdown or closes the Markdown tab, and it opens only from a Markdown text editor.
- Interface: `preview()` moves out of `host.mjs` into `apps/vscode/src/preview.mjs`, with one job: the side preview and what it follows. It follows a document, not a text editor. `relay.openSidePreview` and `relay.showAllViews` take an optional URI, which is what VS Code passes from a menu.
- Behavior:
  - The preview changes file when a person focuses another Markdown file. Focusing anything else (code, a terminal, a chat, another preview, no editor at all) leaves the drawing, its selected view and its step as they are.
  - Closing the Markdown tab leaves the drawing. The preview goes on following the file on disk: when an agent changes it, the drawing changes, and it does so for as long as the preview is open, although VS Code closes a document that no editor shows. Read the URI again with `workspace.openTextDocument` when the document closes and when a file watcher for that one file reports a change. A file that is deleted leaves the last drawing and says that the file is gone. When it comes back, it's drawn again. An untitled document that closes leaves the last drawing, with nothing to follow.
  - **Relay: Open Side Preview** is in the Explorer's menu and the editor title's menu for a Markdown file, and works when no text editor shows the file, as with an editor of Cursor's own or VS Code's Markdown preview. It's enabled whenever it can work: from the Command Palette without a URI it takes the active text editor, then the file of the active tab when that is Markdown (`window.tabGroups.activeTabGroup.activeTab.input` has a `uri` for text, custom and notebook tabs), and only then says to open a Markdown file.
  - **Show All Views** gets the same URI, menu entry and rules for opening. It keeps its own way of following a file unless the new one replaces it with less code.
  - **Reveal source** opens the document in the column it was last shown in, and beside the preview when there is none.
  - Export, rename, Problems, quick fixes and the stale answer checks stay as they are.
- Invalid inputs: a URI that isn't Markdown, a URI that can't be read, two quick changes on disk, a change while the last one is drawn, a preview closed while a file is being read.
- Mutations: focusing a code file clears the preview; a closed document stops the updates; the URI from the menu is ignored; a deleted file clears the drawing.
- Out of scope: VS Code's own Markdown preview, a preview that opens by itself, docs, the version number.

## Log

- 26 December 2026, after 0.2.0 was merged: the owner asked for Relay's drawings in VS Code's own Markdown preview too. It's built on the branch `markdown-preview`, with `relay.markdownPreview.enabled` to turn it off. All the gates pass, and so does the desktop check in both trust modes. A review by Codex had nine findings. Eight are fixed. The ninth, that each edit reads the whole document again, stays: it takes about 10 ms with 48 diagrams. Trying it in a real window found one more: an open walkthrough stopped playback on every edit. Merged to `main` the same day.
- Release candidate 0.2.0: `candidate:check` passes on `prod` (46 passed, and 4 skipped that need macOS), and `candidate:desktop` passes in a real VS Code 1.150 in both trust modes. Three tests failed first. One named version 0.1.0, and two read Problems before the extension's own check of the document had finished.
- The full run of the landing page's gate had three failures, all `ERR_NETWORK_CHANGED` from the host's network. Those specs passed when they ran again, and so did a later full run (465 passed). It's the third time in this work.
- Final review: seven findings, six held and fixed: a closed tab redrew unchanged text and lost the step, no test covered that, an error before the panel was ready was lost, the column of a visible file had no test, and the browser tests ignored page errors. The sixth is now the rule: problems stay listed while the side preview follows a closed file. The seventh is a follow-up. Fixed with them: the preview forgot the selected diagram when several had no name.
- Lane 4c's preview was tried in a real VS Code 1.150 window: opened from the Explorer, edited on disk with and without an editor, replaced, deleted and restored, and left alone for three minutes. The try found two more: Relay's button had VS Code's own icon, and its menu entries didn't say Relay.
- Phase 3 review: five findings, all held and fixed: a conflict shown after a save that restored line endings, a link that removed the token from the address, a second tab that didn't hear of a save, the wrong message after a failed or cancelled switch, and port 80.
- The owner said during phase 3 that seeing the drawing in the IDE matters most, since agents write the source. Lane 4c was added for that: in VS Code 1.150 the preview draws well, but it goes blank when a person leaves the Markdown file.
- The extension can't be checked in a Cursor window here. Cursor opens none without a login.
- Lane 4b's brief asked for a copied picture, which Playground doesn't offer. It tests the copied link instead.
- Lane 4b started before phase 3 was tagged, because it only adds a test file.
- Phase 2 review: six findings, all held and fixed. A mistake in one fence hid the suggestions in the views inside it, highlighting colored prose and labels, 50 ordinary diagrams stopped completion, a hover stopped a completion, and two tests couldn't fail. The gate also found that completion loaded a Markdown parser when the extension starts.
- Phase 2, on landing: problems stay listed until the next answer, and a Gantt chart isn't offered `legend`. One landing page test failed with `ERR_NETWORK_CHANGED`, which is the host's network; it was run again.
- Lane 3a's review: five findings, all held, and two more on landing. Sent back: a save that rewrote every line ending of a mixed file, a folder that comes back and isn't followed on Linux, an address printed only after the browser opener exits, a second name for a file that misses a save, two rules without a test, a limit of 200 that counted files without diagrams, and one unreadable file that ended the command.
- Phase 1 review: six findings, two of them blocking, and all held. Fixed: patterns that start with `..`, absolute patterns below a link, a pipe given as a path, links that kept an ordinary diagram whose layout failed, and the reason `link` gives when it can't draw the only diagram. A pattern may now name a hidden or linked folder outright, as a plain path may, and a wildcard still never follows one. The sixth is a follow-up.
- Phase 1's gate caught the longer labels taking what a page downloads over its limit of 35 KiB. The code was trimmed, and the limit stays. `rr landing` passed before that trim and hasn't run since; phase 2's gate runs it.
- Phases 2 and 3 share one scaffold on the landing branch, without tests, because their files don't overlap and their lanes write their own tests from the lists.
- Lane 1b asked for `src/source/notices.ts` and `tests/source.test.mjs`, which hold the warning's code and two outdated cases. Given, and later four payload and layout tests that held the old limits.
- Lane 1a landed with two lines of wiring in `bin.ts`. Fixed on landing: a folder named through a link was refused, a dangling link in a folder ended the whole run, and a file whose only diagram is broken said all its diagrams were valid.
- 25 December 2026. Plan written from `daily-use.md`. The worktree is `.claude/worktrees/daily-use`.
- The plan critique had eight findings and all held. They changed the long names (only parts and messages grow), where errors become warnings, the limit of 50 fences, `rename`, who owns the extension's manifest, a deleted file in `relay preview`, and the target below. Rejected in part: `review: lane` marks for phase 1, because its phase review blocks the tag and reads the same diff right after. Phase 3's lane a keeps the mark, because it guards the person's files.
- Mermaid 13.0.0 accepts 149 of the 154 diagrams in the private set. Relay accepts 134 of those, 90%. The 12 label cases bring it to 146, 98%. The other three are a flowchart with over 100 links and two Gantt tasks that end before they start.

## Follow-ups

- On a phone, a name of more than about 200 characters in a circle or a stadium gives a drawing wider than the page, and `check` says that it scrolls. A rectangle fits. (phase 1 review)
- (Being done in the clean architecture work.) `apps/vscode/src/host.mjs` still holds the SVG export and the repairs, and `span` is written three times. Move them to `export.mjs`, `repairs.mjs` and a small module of their own. (final review)
- Copy a reference to a single part in `relay preview`. It needs parts that can be selected in the drawing.
