# Plan: Relay reader and hosts

Skill: deliver. Profile: deliver.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-15. Timebox: none. Landing branch: deliver/feasibility.
Gate: npm run verify. Filtered tests: node --test tests/NAME.test.mjs. Typecheck: npm run check.
Worktree setup: npm ci. Shared checkout with disjoint ownership. Base 1372253.

## Spec

Implement reviewed RFCs 020–023. Parent owns 020 and integration, including all root scripts, manifests, web build, CSS for Markdown, fixtures and integrated QA. Pause before 024. See RFCs/Review.md.

## Contracts

Import {mountReader,renderMarkdown} from 'relay-diagrams/reader'. renderMarkdown(markdown,{instanceId,plainFlowcharts:true,theme:'auto'}) returns Promise<Result<Article>>. Article extends Publication with html:string and document:Document from relay-diagrams/markdown. Publication has roots, report, diagnostics. html is inert article markup with a wrapper [data-relay-block="0"] per rendered root (zero-based index into roots). A standalone precompiled host can use mountArticle(container) from 'relay-diagrams/bootstrap' returning Result<{destroy()}>. Load figure.css, interactive.css, reader.css.

mountReader(container,{instanceId,plainFlowcharts:true,theme:'auto',worker:()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'})}) is synchronous Result<Reader>. All options optional. Parent supplies web worker.js in web output next to app.js. Hosts bundle via esbuild with ESM splitting. Without worker, runs locally. Methods reader.update(markdown,{documentId?:string,path?:string,blockIndex?:number,theme?:"light"|"dark"|"auto"}) -> Promise<Result<Article>>, reader.article() -> Article|undefined, reader.current(rootIndex?:number) -> {root,view,element,step?:string,player?:Controller}|undefined where root is PreparedRoot, view PreparedView, element is the wrapper, step is the explicit outcome id (otherwise undefined), player as in Phase 4. Default root index is the last interacted with, initially 0. reader.destroy() void. reader.current() updates before 'relay-change' bubbles from container on view change, step selection and root focus/click. update with same documentId preserves unchanged roots, restores path and selected step on edits where possible. Errors in a diagram return ok Article with report.valid=false. Unreadable documents return !ok. Guard against async supersession. Use document.blocks.findIndex(b=>b.range.start===view.range.start) for original source index. Never put source in URLs.

Web contract: apps/web/index.html references ./app.js and ./app.css. apps/web/app.mjs imports './app.css' then {mountPlayground} from './playground/index.mjs' (module imports its own CSS) and imports {examples} from './examples.mjs' (parent supplies object mapping shop, platform, rr, foreman, billing, checkout, walkthrough to Markdown strings). Parent builds to .qa/web with compiled app.js, app.css, worker.js, index.html, embedded example. Web shell owns theme, examples, Read, file/paste, dirty prompts, downloads of revised documents, tab switching and mounts a persistent Playground. Shell sets data-theme=light|dark on html. Parent bundles reader styles automatically. Use #read and #playground. Shell opens Playground on Shop by default.

mountPlayground(container,{examples,onApply,onCancel,worker}) returns {open({markdown,documentId,blockIndex?,path?,revision?}),dirty(),destroy(),setTheme(theme)}. open starts a new draft. If blockIndex is supplied, edit only that normalized body with live contextual preview, return to Read via explicit Apply or Cancel. onApply({markdown,documentId,revision,blockIndex}) receives full revised raw document proposed by editor, returns Promise<boolean>. Host checks original id, revision and that bytes outside block are unchanged. For standalone playground provide full Markdown download. Both hosts use system font with ink #141b19, muted #56635f, blue #204dbd, white, thin borders, restrained radii, match scripts/demo. Read agent and Playground agent coordinate CSS/contract directly.

### Phase 1: Host implementations
Depends on: none

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/web/read/, apps/web/app.mjs, apps/web/index.html, apps/web/app.css, evidence/021/, tests/read.test.mjs | 020,021 | tests/reader.test.mjs | astra | merged | shared | file and edit transitions verified |
| b | M | apps/web/playground/, evidence/022/, tests/playground.test.mjs | 020,022 | tests/reader.test.mjs | astra | merged | shared | repair and export journeys verified |
| c | M | apps/vscode/, evidence/023/, tests/vscode.test.mjs | 020,023 | tests/reader.test.mjs | astra | merged | shared | packaged side preview exercised |

#### Lane a brief
Verify local import, safe replacement, cancellation, dirty return, inline reading and narrow layout.
#### Lane b brief
Verify import, repair, edits, copy fidelity and export identity with real diagrams.
#### Lane c brief
Verify desktop install, stale guard, diagnostics, ownership, export and disposal.

## Integration record

15 December 2026. All three lanes are integrated into the shared working tree against the reader contract. Lane status records integration only. The Phase 4 checkpoint is committed. No Phase 5 commit, merge, tag, upload or deployment has been made. See [local QA](https://github.com/steamfield/relay/blob/research-archive/evidence/020/README.md) for the build, app entry points, measured limits and validation.

## Review log

The first edit after layout exposed a conflict between ELK and the worker message handler. The reader now owns its worker port. The browser checks also caught repeated invalid edits dropping a previous preview, detached outlines ignoring outside clicks and a WebKit resize notification loop. The fixes preserve the last bounded preview, bind dismissal to the owner document and defer resize writes until the next frame.

Product review found four issues. An unrelated broken block prevented Apply. Identical systems opened the wrong nested preview. Unsupported graph downloads could throw. The initial SVG label could disagree with the rendered layout. Scope diagnostics to the edited block and newly introduced problems, address the exact source block, preserve the wrapped fallback and refresh the layout after drawing. A separate regression verified standalone step selection across edits. All seven focused recheck cases passed. The full suite passed locally and in a clean copy.

22 December 2026. Agent QA [withheld sign-off](https://github.com/steamfield/relay/blob/research-archive/evidence/020/qa/README.md) over an edit lost while another file was opening, lost history on theme change, an offscreen error and late figures. A [recheck](https://github.com/steamfield/relay/blob/research-archive/evidence/020/qa/recheck/README.md) then signed off with conditions. All findings from both are [fixed with regression tests](https://github.com/steamfield/relay/blob/research-archive/evidence/020/README.md#fixes-after-the-first-qa-report).

## Follow-ups

Pause for owner QA before 024. Verify physical devices, screen readers, Firefox, native dialog behavior and other host profiles. Complete outstanding acceptance evidence and run the pilot against the frozen candidate.
