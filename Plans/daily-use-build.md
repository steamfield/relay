# Plan: building daily use

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 25 December 2026. Timebox: none. Landing branch: deliver/daily-use.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs` for the library, the extension and the web app, and `npm --prefix apps/cli test -- <file>` through rr for the command (see Runner). Typecheck: `npm run check` and `npm --prefix apps/cli run typecheck`.
Runner: `rr` on the `prod` host for tests. Builds, typechecks and lint run locally. The command's unit tests: `rr run "npm run build:cli && npm --prefix apps/cli test -- <file>"`.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.

Where this stands: phase 1 is running. The [log](#log) has what happened.

## Spec

Build items 2, 3 and 4 of [daily use](daily-use.md), prepare 0.2.0, and run the part of the [launch check](roadmap.md#launch-check) that needs no person. The readers are developers and coding agents who keep Mermaid in Markdown.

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
    apps/vscode/src/problems.mjs         reports problems for open Markdown files, with or without a preview
    apps/vscode/src/language.mjs         completion and hover providers, over the worker
    apps/vscode/syntaxes/relay.json      highlights Mermaid and %%@ lines inside a fence
    apps/vscode/snippets/relay.json      three snippets

    apps/cli/src/preview/protocol.ts     the types the server and the page share
    apps/cli/src/preview/files.ts        reads, watches and saves the files preview was started with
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
| a | M | apps/cli/src/commands/, apps/cli/src/core/, apps/cli/src/services/, apps/cli/src/mcp/, apps/cli/src/guide/, apps/cli/src/errors.ts, apps/cli/tests/, apps/cli/e2e/ | contracts, apps/cli/src/services/source.ts, apps/cli/src/core/check.ts | | astra | pending | | `rr cli` passes |
| b | M | src/source/mermaid/, src/payload/, src/layout/, src/render/, src/story/, tests/long-names.test.mjs, tests/label-tags.test.mjs, tests/mermaid.test.mjs, tests/sequence-source.test.mjs, tests/state-source.test.mjs, tests/er-source.test.mjs, tests/class-source.test.mjs | contracts, src/source/mermaid/labels.ts, src/layout/measure.mjs | | astra | pending | | the new tests and every source test pass |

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

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/vscode/src/problems.mjs, apps/vscode/src/host.mjs, tests/vscode-problems.test.mjs, tests/vscode.test.mjs | contracts, apps/vscode/src/compiler.mjs | | astra | pending | | |
| b | M | src/author/commands.ts, src/author/complete.ts, src/author/explain.ts, apps/vscode/src/language.mjs, tests/complete.test.mjs, tests/vscode-language.test.mjs | contracts, src/source/commands.mjs, src/author/mentions.ts | | astra | pending | | |
| c | S | apps/vscode/syntaxes/, apps/vscode/snippets/, tests/vscode-grammar.test.mjs | contracts, Language.md | | astra | pending | | |

The scaffold owns what makes the extension load: `apps/vscode/package.json` (publisher `steamfield`, engine `^1.128.0`, `onLanguage:markdown`, the grammar and the snippets), `apps/vscode/build.mjs`, the job table in `apps/vscode/src/worker.mjs`, the exports of `@steamfield/relay/author`, `tests/candidate/`, and the publisher and engine written in `scripts/candidate/desktop/`.

(Briefs are written while phase 1 runs.)

### Phase 3: `relay preview`

Demo: `node dist/cli/relay.js preview Examples/shop.md`
Depends on: phase 1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/preview/files.ts, apps/cli/src/preview/server.ts, apps/cli/src/core/preview.ts, apps/cli/src/commands/preview.ts, apps/cli/src/errors.ts, apps/cli/tests/preview.test.ts, apps/cli/tests/preview-server.test.ts, apps/cli/e2e/preview.test.ts | contracts, apps/cli/src/services/files.ts, apps/cli/src/core/mcp.ts | | astra | pending | | |
| b | M | apps/web/local/, apps/web/playground/, scripts/web/local.mjs, tests/preview-page.test.mjs | contracts, apps/web/app.mjs, scripts/web/build.mjs | | astra | pending | | |

The scaffold owns `apps/cli/src/preview/protocol.ts`, `apps/cli/build.mjs`, the package's `files`, and wiring the command into `apps/cli/src/cli.ts`.

(Briefs are written while phase 1 runs.)

### Phase 4: ready to tag

Demo: `npm run candidate && npm run candidate:check`
Depends on: phase 2, phase 3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, Language.md, README.md, Apps.md, Product.md, Architecture.md, CHANGELOG.md, apps/vscode/README.md, apps/cli/README.md, tests/docs.test.mjs, tests/docs-regressions.test.mjs, tests/guides.test.mjs | contracts | | astra | pending | | |
| b | S | tests/browsers.test.mjs | contracts, tests/browser.test.mjs | | astra | pending | | |

The version number and `AGENTS.md` are changed inline when the phase lands.

## Log

- 25 December 2026. Plan written from `daily-use.md`. The worktree is `.claude/worktrees/daily-use`.
- The plan critique had eight findings and all held. They changed the long names (only parts and messages grow), where errors become warnings, the limit of 50 fences, `rename`, who owns the extension's manifest, a deleted file in `relay preview`, and the target below. Rejected in part: `review: lane` marks for phase 1, because its phase review blocks the tag and reads the same diff right after. Phase 3's lane a keeps the mark, because it guards the person's files.
- Mermaid 13.0.0 accepts 149 of the 154 diagrams in the private set. Relay accepts 134 of those, 90%. The 12 label cases bring it to 146, 98%. The other three are a flowchart with over 100 links and two Gantt tasks that end before they start.

## Follow-ups

- Copy a reference to a single part in `relay preview`. It needs parts that can be selected in the drawing.
