# Saved diagrams, sharing and publishing

> **Status:** Proposal, 25 December 2026. Put off by the owner the same day: nothing is built, no Cloudflare database or storage is set up, and the [decisions](#decisions-for-the-owner) are open. Reviewed once by `ce:devils-advocate`, with [what changed](#review) at the end.
> **Asked for by:** the owner, as a feature request.
> **Closest prior work:** OpenStudio's library and projects (shipped 19 December 2026), its accounts server, and its publishing design (`openstudio:plans/28-publishing-to-cloudflare.md`, privately tested 20 December, public rollout pending). Paths starting `openstudio:` are in that repository.

## Summary

People sign in to Relay, keep their diagrams in projects, and open them on any device. From there they can share a diagram by link, publish it to a page anyone can see, and embed it in another site.

Diagrams are saved on a server from the first version. We don't build a library in browser storage first. The editor keeps working without an account, exactly as it does today.

It reuses OpenStudio's product model and its publishing rules. It doesn't reuse OpenStudio's server, which is built for invited members of one workspace. A Relay document is a few kilobytes of text, and a Cloudflare Worker with a database can hold it. [Where it runs](#where-it-runs) gives the reasons, and it's the first thing to decide.

## Problem

Playground holds one draft. Closing the tab loses it. The only way to keep a diagram is to copy its Markdown, download a file, or copy a link that holds the whole diagram.

Those links are private and free, but each one is a frozen copy. Editing the diagram makes a new link, and everyone who has the old one keeps seeing the old drawing. There's no list of what you made, no second device, and no page to point people to.

The people this is for:

- An author with more than one system to explain, who comes back to edit a diagram weeks later.
- A developer who asked a coding agent for a diagram and wants the team to review one address that stays current.
- A writer who wants a diagram in Notion, a blog or a docs site that takes an iframe but can't run Relay.

No user has asked for this yet. Relay went public this week, so the evidence is the owner's own use and the way OpenStudio, Excalidraw, Eraser and Mermaid Chart work. [Phase 1](#phases) is sized so that we learn whether people sign in before building the rest.

## Why not start with browser storage

A local library would need a projects page, rename, delete, search, storage-full handling and an export, and then a migration into accounts. Each has a server version that replaces it. It also fails at the first thing asked of it, opening a diagram on another device, and Safari can delete a site's storage after seven days without a visit.

One local thing is worth keeping: when somebody signs in from a draft, the draft has to survive the trip to the sign-in page and back. That's one entry in `sessionStorage`, not a library.

## What people can do

### Signed out

Nothing changes. Playground opens, draws, exports and copies links with no account and no request to our server. A **Save** button is new. It puts the draft in `sessionStorage` and goes to `/app/`, which asks the author to sign in with GitHub and then saves the draft and opens it.

Playground itself never calls our server. Its security policy blocks every request today (`apps/landing/public/_headers`), which is how the site keeps its promise that a diagram stays in the browser. That policy and its test stay as they are, and `/app/` has its own.

### Diagrams and projects

The unit people save is a **document**: the Markdown in the editor, which can hold several connected diagrams. The interface calls it a diagram. A **project** is a named group of them. As in OpenStudio, filing is separate from the diagram itself, so a diagram can be in one project or in none, and moving it doesn't change its history.

- `/app/` lists projects and recent diagrams, each with its name, a small drawing and when it was last edited. It has New diagram, New project and search by name.
- `/app/p/<project>` lists that project's diagrams. Rename, archive and delete the project here. Deleting a project keeps its diagrams unless the author chooses otherwise.
- `/app/d/<diagram>` is the Playground editor with a name, the project it's in, and "Saved" or "Saving…".

Changes save by themselves shortly after typing stops. A save says which revision it started from. If another device saved in between, the editor keeps the author's text, says so, and offers both versions. It never overwrites one with the other: the author keeps theirs, takes the other, or saves theirs as a copy. Each save carries an ID, so a save that landed but whose reply was lost isn't taken for somebody else's.

Autosave always sends the whole document. **Edit this view** puts one fence in the editor, so autosave waits until the author presses Apply or Cancel.

The author can open an earlier revision and restore it. Deleted diagrams go to Trash for 30 days. A published diagram has to be unpublished first, and the dialog offers to do both. **Download everything** gives a zip of Markdown files, because the text belongs to the author.

A diagram that doesn't compile still saves. It's text, and the author may be halfway through.

### Share, publish and embed

There are three levels, and the author picks one for each diagram:

| Level | Who can see it | What they see |
| --- | --- | --- |
| Private, the default | The author | |
| Link | Anyone with the address. Search engines are told not to index it | The last published version |
| Public | Anyone. It's indexed, and listed if we build a gallery | The last published version |

Link and Public both publish. **Publish** makes a version. Later edits show "Unpublished changes" until the author presses **Publish changes**. The address and the embed code never change, so correcting a diagram corrects it everywhere. **Unpublish** replaces it with "This diagram is no longer available" at the same height.

Publishing gives a page address, an iframe snippet, and image addresses for places that only take pictures: one SVG in light and one in dark, both of the desktop drawing before Play. The page plays steps and opens parts, follows the reader's light or dark setting, and has Open in Playground, which opens the source as a new draft. A link in a diagram opens in a new tab, because many sites refuse to load inside an iframe.

Publishing shows the source, including comments inside the fences. The text around the diagrams isn't published. The dialog says both, and shows what will be shared.

"Copy link", which holds the diagram in the address, stays. It needs no account and reaches no server. The menu explains the difference: one is a copy, the other stays current.

### What this doesn't include

- Editing together at the same time, comments, or teams that share a project. The database gives each diagram an owner row that can become a workspace later.
- Anonymous publishing. OpenStudio designed it, had it reviewed and deferred it (`openstudio:plans/28-publishing-to-cloudflare.md`, "Deferred: anonymous publishing").
- A gallery, search across public diagrams, profiles or likes. It needs moderation, and enough good diagrams to be worth visiting.
- Payment, custom domains, passwords on a link, or reader counts.
- Saving from VS Code, the command or an MCP server. The API should make this easy later.

## What we take from OpenStudio

| OpenStudio has | For Relay |
| --- | --- |
| Projects and assignments kept apart from chart bodies (`openstudio:packages/library/src/projects.ts`), with rename, archive, delete, undo, and refusals for duplicate names | Take the model and its rules. Rewrite the storage, which is a file catalogue there and database tables here |
| Library and project pages, with their design boards and tested empty, error and Trash states | Take the page structure. Relay's pages have their own look, and need a much smaller set: no filters, bulk actions or list and grid switch at first |
| Revision checks on save, and a visible conflict | Take as it is |
| Publishing as fixed files: numbered versions behind an unchanging address, a check on the expected version, an "unpublished changes" fingerprint, unpublish with a cache purge | Take the rules. The code that commits a version can't move, because it relies on one server process: an in-memory queue, and a rollback of every unfinished publish before each write (`openstudio:apps/api/src/publish/writer.ts`, `service.ts`). [Committing a version](#committing-a-version) replaces it |
| Smaller parts of publishing: the cache purge (`purge.ts`), the storage interface (`storage.ts`), the limits (`quota.ts`), the "no longer available" page (`openstudio:packages/core/src/published-page.ts`), and the Cloudflare rules with a script that checks them live (`openstudio:deploy/publishing/`) | Take, with small changes |
| Published files on `cdn.steamfield.io`, apart from the app | Take the idea, but on Relay's own host. See [Safety](#safety) |
| Accounts on a server you run yourself, by invitation, with Better Auth and SQLite | Take Better Auth, [chosen by the owner](#decisions-for-the-owner). Don't take invitations: Relay needs people to sign up by themselves |
| A routing Worker, a tunnel and a Docker server on the owner's machine | Don't take |

The two products differ in three ways that matter here. A chart project can be 20 MB and carries data, fonts and map shapes, while Relay's limit is 32 KiB for each block. OpenStudio's demo is for invited members, while Relay wants strangers. And OpenStudio is meant to be self-hosted, which nobody has asked of Relay's library.

## Where it runs

| | A. Worker, D1 and R2 | B. OpenStudio's server on a rented host, published files on R2 | C. A rented backend such as Supabase |
| --- | --- | --- | --- |
| A server to patch, back up and restart | No | Yes | No |
| Published pages stay up when the app is down | Yes | Yes | Yes, if they're on R2 |
| Strangers can sign up | To build | To build. Sign-up is off in its code (`auth.ts:88`), and everybody in a workspace can see its charts | Included |
| Code reused | Rules, interface shapes and small modules | The most: accounts, projects, storage and publishing. The build step is about charts and has to be replaced | The least |
| More than one publish at once | Has to be designed | Works, on one process | Has to be designed |
| Cost at launch | $5 a month | A small host, not priced here | Not priced here |
| Fits how Relay deploys today | Yes, the site is already a Worker | A second deployment, and a route from the site to it | Partly |

B is closest to what the owner expected, and it's a real option. It would reach phase 2 sooner. Running it on the owner's own machine, as the OpenStudio demo plans to, would make that machine a dependency for everybody's saved work.

**Recommendation: A.** The deciding difference is who the product is for. OpenStudio's server holds one workspace, whose members were invited and can see each other's charts. Relay needs many strangers who can't. We expect that changing this throughout a copy of the server would use up much of what the copy saves, and it leaves a machine to look after. Nobody has estimated either. If the owner would rather have one codebase for both products, choose B and do that work in OpenStudio.

What it costs, from Cloudflare's pages on 25 December 2026:

- [Workers](https://developers.cloudflare.com/workers/platform/pricing/) free allows 100,000 requests a day and 10 ms of CPU for each. Paid is at least $5 a month, with 10 million requests and 30 million CPU ms included.
- [D1](https://developers.cloudflare.com/d1/platform/pricing/) free allows 5 million rows read and 100,000 rows written a day, and 5 GB. A row can hold 2 MB, and a database 500 MB free or 10 GB paid. Restoring to an earlier minute goes back 7 days free, 30 paid.
- [R2](https://developers.cloudflare.com/r2/pricing/) free holds 10 GB with 1 million writes and 10 million reads a month, and doesn't charge for downloads.

A document of 20 KB with 20 kept revisions is 400 KB, so 10 GB holds about 25,000 of them. One account at its limit uses 50 MB, so 200 such accounts would fill it. An alert at 5 GB gives time to move revisions to R2. Start on the paid plan: 10 ms is likely too little for checking and drawing a published diagram, and going over the free request limit would turn people away from their own diagrams.

Pages that need no account stay static files. Only `/api/*` and `/app/*` run code, the second just to answer every address there with the same page. So an outage there leaves the site, the docs and Playground working.

### Parts

```mermaid
flowchart LR
  author[Author's browser]
  reader[Reader's browser]
  api[Relay API]
  db[(Accounts, projects and diagrams)]
  files[(Published pages)]
  github[GitHub sign-in]
  author -->|Save and publish| api
  api --> github
  api --> db
  api -->|Each published version| files
  reader -->|Open or embed| files
  %%@relay 1
  %%@kind github external
```

- `apps/landing` stays the static site. Its Worker gains a script for `/api/*` and `/app/*`. `_headers` covers static files only, so the script sets its own headers. The change to `wrangler.jsonc` comes with a test.
- `apps/api` is new: routes, the database, sign-in, publishing.
- `apps/web` gains the library pages, and a `store` module the editor saves through. The editor doesn't know about HTTP.
- No account code goes in `src/`. It does need one split, described under [how a published page is made](#how-a-published-page-is-made).

### Data

- `user`, `session`, `account`: whatever the sign-in library needs, and `role` and `suspended_at` on the user.
- `project(id, owner_id, name, archived_at, created_at)`, with one name per owner whatever its case.
- `document(id, owner_id, project_id, name, markdown, colors, revision, last_save_id, updated_at, deleted_at)`. Playground keeps its colors in the browser today, so without `colors` a diagram would look different on another device.
- `document_revision(document_id, revision, markdown, colors, saved_at)`: at most 20, and at most one for every ten minutes of editing.
- `publication(document_id, public_id, visibility, status, current_version, fingerprint, height, published_at)`
- `publication_version(document_id, version, source_hash, drawing_hash, keys, bytes, created_at)`: the newest 10. Nothing links to an older one.
- `usage(owner_id, day, publishes, bytes)` and `report(id, public_id, version, reason, created_at, decided_at)`

`public_id` is random, so an address can't be guessed or say how many diagrams there are. Every query filters on the signed-in owner, in one place, with a test for each route that somebody else gets "not found".

### How a published page is made

Relay's compiler includes a layout engine and Mermaid's parser. Fifteen connected views take 0.5 to 0.9 s of CPU on a laptop ([measured](agent-tools-hosted.md)). The server doesn't have to run it:

1. The browser has already compiled the diagram for the preview. It sends the source, the prepared drawings, the index that connects them and the links from tasks to systems.
2. The Worker checks each drawing with the same strict validator a published page uses (`src/payload/`, which refuses unknown fields), checks that the index and links match the drawings, and makes the HTML and SVG itself.
3. It writes the files to R2 and [commits the version](#committing-a-version).

`src/payload/` and `src/render/` don't import the compiler. The code that joins connected views into one page does: `src/publish/root.ts` imports the layout engine and holds the writing code too. Phase 2 starts by moving the writing part into a module of its own.

The Worker never accepts HTML or SVG from a browser. A drawing might not match its source, so a page could show one thing and Open in Playground another. Reports are judged on the drawing, and both hashes are kept.

Each version keeps the player it was made with, so a Relay release can't break a page that's already embedded. Players are stored once for each release and never deleted.

Drawings that Mermaid makes (pie charts, mindmaps and three others) are SVG inside the prepared data. `src/picture/svg.ts` accepts only a list of known markup, with no links, scripts or styles. This is still the part to test hardest, because it now stands between strangers.

### Committing a version

1. Write the files under a new random prefix.
2. Move `current_version` in one statement that also checks the version the author started from. If another publish got there first, delete these files and say so.
3. The unchanging address is answered by a page that names the current version, cached for 60 seconds. Write it after step 2. If that write fails, a scheduled job writes it again from the database, which is always right.
4. The same job deletes files that no version names.

A Durable Object for each publication would put these in order without the job. Decide between them in phase 0.

## Safety

Accepting strangers' content is the largest change here, and most of its cost is running it.

- **Published pages get their own host**, not relay.steamfield.io, so a flaw in one can't reach a signed-in session. Strangers publish here, so OpenStudio's own review says a separate registered domain is the stronger choice. It also keeps an abuse report from affecting steamfield.io. A domain costs about $10 a year.
- **The published host has its own security policy.** Start from OpenStudio's (`openstudio:deploy/publishing/rules/response-headers.json`): nothing by default, scripts only from the stored players, no forms, and framing allowed. Its rule tells search engines to stay away from everything, so ours sets that for each page instead.
- **Embedding** allows any site to frame published pages and none to frame the app.
- **Links inside diagrams** can lead anywhere, so published pages mark them `nofollow` and open them in a new tab. The renderer needs an option for both. They already have `noopener noreferrer`.
- **Limits:** 1 MB for each document, and 50 MB, 500 documents and 50 publishes a day for each account. The 50 MB counts revisions and published files. 60 saves a minute. The whole service has a storage limit and a monthly limit on writes to R2. Playground opens files up to 2 MB, so saving a larger one says it's too large to save and offers a download. A switch turns off sign-up, and another turns off publishing, without a deploy.
- **Reports:** every published page has a Report link. An administrator can unpublish any page and suspend an account, which takes its pages down too. Somebody has to answer that mailbox, and today that's the owner.
- **Legal:** Terms and an updated privacy page before anybody else can sign up. A registered DMCA agent before anybody else can publish.
- **Leaving:** deleting an account deletes its diagrams, published pages and revisions at once, and backups within 30 days.
- **Our own logs** never hold a diagram's text or name.

The site says today that diagrams stay in the browser. That stays true of Playground. `Apps.md` says "No silent sharing, project accounts or cloud history in v1", and this changes that on purpose. `README.md`, `Product.md`, `docs/getting-started.md`, `docs/agents.md`, `docs/command.md` and the privacy page have to say what saving changes, in the same release.

## When things go wrong

| What happened | What the author sees | Their text |
| --- | --- | --- |
| No connection, or our server is down | "Not saved. Trying again." The editor keeps working | In the editor, and sent when it reconnects. Closing the tab asks first |
| Signed out in another tab, or the session ended | "Sign in to save your changes" | In the editor |
| Another device saved first | "This diagram was changed somewhere else" with both versions | Both are kept |
| Over a limit | Which limit, and what to do | In the editor. Copy and download still work |
| Publishing failed | "Not published. The last version is still up." | Unchanged |
| Opening somebody else's private diagram | The same "not found" as an address that doesn't exist | |

## Phases

Each can ship alone, and each has a reason to stop there.

**0. Tests that decide the design.** One or two days.
- Better Auth on our Worker: GitHub sign-in, sessions and deleting an account, end to end. Its code supports D1 directly, without interactive transactions, so leave its `transaction` option off.
- Validating and rendering the 15-view shop and a mindmap in a Worker: CPU time, memory and size.
- Two publishes of one diagram at the same moment, with a scheduled job and with a Durable Object.
- A picture for social cards. Drawing one on a server is [an open question](agent-tools-hosted.md#do-this-first-a-one-day-test). If it fails, those cards show Relay's own picture.
- A published page in an iframe in Notion, a WordPress post and a GitHub Pages site.

**1. Save.** Sign in with GitHub, projects, the library pages, autosave, conflicts, revisions, Trash, download everything, delete account, suspend an account, terms and the privacy page. Stop if few accounts save a second diagram.

**2. Share a link and embed.** Split `src/publish/root.ts`. Publish, versions, unpublish, the page with Open in Playground, the iframe, the SVG addresses, the separate host, reports and the DMCA agent.

**3. Public pages.** Indexing and social pictures.

**4. A gallery,** if there are enough public diagrams, with a person approving what's listed.

## How we'll know it worked

There's no baseline, so these are guesses to argue with. They're counted from the database, and not by following people. Playground sends no events, so we can't know what share of the people who draw something sign in. Counting that would need a change to the privacy page, and isn't proposed.

| Question | Target, eight weeks after each phase |
| --- | --- |
| Do people want to keep diagrams? | 1 in 3 accounts saves a second diagram |
| Do they come back? | 3 in 10 accounts edit a diagram in a second week |
| Is sharing worth it? | 1 in 5 saved diagrams is published |
| Did anybody lose work? | No reports |
| Is it cheap? | Under $10 a month below 5,000 accounts |

## Decisions for the owner

1. **Where it runs.** Recommended: a Worker, D1 and R2 on the $5 plan. The alternative is OpenStudio's server, extended to strangers and hosted for both products.
2. **Who can sign up.** Recommended: anyone with a GitHub account. It suits the first audience and makes abuse a little harder. Google and email links can follow, for readers who aren't developers. The alternative is OpenStudio's request-and-approve, which is safer and slows down the thing we want to learn.
3. **The host for published pages.** Recommended: a separate registered domain, bought before phase 2.
4. **One account for Relay and OpenStudio.** Recommended: not now. Keep the account id our own, so the two can be joined later.
5. **Who answers reports.** Phase 2 can't start without a name.

Decided on 25 December 2026: **sign-in uses Better Auth**, not Clerk. Users and sessions stay in the same database as the diagrams, there's no other company holding them, and OpenStudio uses it too. Diagrams refer to our own user ID, and calls to Better Auth stay in one module, so it can be replaced.

## Review

`ce:devils-advocate` checked the first draft against both repositories on 25 December 2026. It found six serious problems and thirteen smaller ones. These changed the design:

- The first draft rejected OpenStudio's server because of the machine its demo would run on. The comparison now assumes a rented host, and the recommendation rests on workspaces against strangers.
- OpenStudio's publishing code can't move to Workers as it is, so committing a version is designed here.
- Connected diagrams need a split in `src/publish/root.ts`, and their index and links have to be checked too.
- Playground's security policy would have blocked saving, so saving moved to `/app/`.
- One account could have filled the database, so there's a limit on bytes.
- The first measure of success couldn't be counted.
- Smaller additions: colors, revisions authors can restore, retried saves, Edit this view, the policy for published pages, light and dark pictures, links in iframes, and terms in phase 1.

The findings about OpenStudio's queue and sign-up setting, Playground's policy and `root.ts` were checked again by hand. The rest were accepted on the reviewer's evidence.
