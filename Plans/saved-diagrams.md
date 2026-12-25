# Saved diagrams, sharing and publishing

> **Status:** Proposal, 25 December 2026. Nothing here is built.
> **Asked for by:** the owner, as a feature request.
> **Closest prior work:** OpenStudio's library and projects (shipped 19 December 2026), its accounts server, and its [publishing design](https://github.com/tryopendata/openstudio) (`plans/28-publishing-to-cloudflare.md`, privately tested 20 December, public rollout pending). Paths starting `openstudio:` are in that repository.

## Summary

People sign in to Relay, keep their diagrams in projects, and open them on any device. From there they can share a diagram by link, publish it to a page anyone can see, and embed it in another site.

Diagrams are saved on a server from the first version. We don't build a library in browser storage first. The editor keeps working without an account, exactly as it does today.

It reuses OpenStudio's product model and its publishing model. It doesn't reuse OpenStudio's server, because a Relay document is a few kilobytes of text and a Cloudflare Worker with a database can hold it. [Where it runs](#where-it-runs) gives the reasons, and it's the first thing to decide.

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

Nothing changes. Playground opens, draws, exports and copies links with no account and no request to our server. A **Save** button is new. Pressing it signed out says "Sign in to save this diagram" and offers GitHub. After signing in, the draft is saved and still open.

### Diagrams and projects

The unit people save is a **document**: the Markdown in the editor, which can hold several connected diagrams. The interface calls it a diagram. A **project** is a named group of them. As in OpenStudio, filing is separate from the diagram itself, so a diagram can be in one project or in none, and moving it doesn't change its history.

- `/app/` lists projects and recent diagrams, each with its name, a small drawing and when it was last edited. It has New diagram, New project and search by name.
- `/app/p/<project>` lists that project's diagrams. Rename, archive and delete the project here. Deleting a project keeps its diagrams unless the author chooses otherwise.
- `/app/d/<diagram>` is the Playground editor with a name, the project it's in, and "Saved" or "Saving…".

Changes save by themselves shortly after typing stops. A save says which revision it started from. If another device saved in between, the editor keeps the author's text, says so, and offers both versions. It never overwrites one with the other.

Deleted diagrams go to Trash for 30 days. **Download everything** gives a zip of Markdown files, because the text belongs to the author.

A diagram that doesn't compile still saves. It's text, and the author may be halfway through.

### Share, publish and embed

There are three levels, and the author picks one for each diagram:

| Level | Who can see it | What they see |
| --- | --- | --- |
| Private, the default | The author | |
| Link | Anyone with the address. Search engines are told not to index it | The last published version |
| Public | Anyone. It's indexed, and listed if we build a gallery | The last published version |

Link and Public both publish. **Publish** makes a version. Later edits show "Unpublished changes" until the author presses **Publish changes**. The address and the embed code never change, so correcting a diagram corrects it everywhere. **Unpublish** replaces it with "This diagram is no longer available" at the same height.

Publishing gives a page address, an iframe snippet, and an SVG address for places that only take images. The page plays steps and opens parts, follows the reader's light or dark setting, and has Open in Playground, which opens the source as a new draft.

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
| Publishing as fixed files: numbered versions behind an unchanging address, a check on the expected version, an "unpublished changes" fingerprint, unpublish with a cache purge | Take as it is. It's reviewed and tested |
| Published files on `cdn.steamfield.io`, apart from the app | Take the idea, but on Relay's own host. See [Safety](#safety) |
| Accounts on a server you run yourself, by invitation, with Better Auth and SQLite | Take Better Auth if the spike passes. Don't take invitations: Relay needs people to sign up by themselves |
| A routing Worker, a tunnel and a Docker server on the owner's machine | Don't take |

The two products differ in three ways that matter here. A chart project can be 20 MB and carries data, fonts and map shapes, while Relay's limit is 32 KiB for each block. OpenStudio's demo is for invited members, while Relay wants strangers. And OpenStudio is meant to be self-hosted, which nobody has asked of Relay's library.

## Where it runs

| | A. Worker, D1 and R2 | B. OpenStudio's server, extended or copied | C. A rented backend such as Supabase |
| --- | --- | --- | --- |
| New machine to look after | No | Yes, the owner's own, behind a tunnel | No |
| Saved diagrams stay available if the owner's machine is off | Yes | No | Yes |
| Code reused | Models and publishing rules | The most code, with chart rules to take out | The least |
| Cost at launch | $5 a month | $0 beyond the machine | $0 to start |
| Fits how Relay deploys today | Yes, the site is already a Worker | No | Partly |

**Recommendation: A.** The site is already a Worker at relay.steamfield.io, so there's no second origin and no tunnel. If Relay lived on one machine at the owner's home, an outage there would lock everyone out of their own work. That's acceptable for an invited demo and not for a public product.

What it costs, from Cloudflare's pages on 25 December 2026:

- [Workers](https://developers.cloudflare.com/workers/platform/pricing/) free allows 100,000 requests a day and 10 ms of CPU for each. Paid is at least $5 a month, with 10 million requests and 30 million CPU ms included.
- [D1](https://developers.cloudflare.com/d1/platform/pricing/) free allows 5 million rows read and 100,000 rows written a day, and 5 GB. A row can hold 2 MB, and a database 500 MB free or 10 GB paid. Restoring to an earlier minute goes back 7 days free, 30 paid.
- [R2](https://developers.cloudflare.com/r2/pricing/) free holds 10 GB with 1 million writes and 10 million reads a month, and doesn't charge for downloads.

A document of 20 KB with 20 kept revisions is 400 KB, so 10 GB holds about 25,000 of them. Start on the paid plan: 10 ms is too little for password-free sign-in and for checking a published drawing, and going over the free request limit would turn people away from their own diagrams.

Pages that need no account stay static files. Only `/api/*` runs code, so an outage there leaves the site, the docs and Playground working.

### Parts

```mermaid
flowchart LR
  %%@relay 1
  %%@kind db store
  %%@kind files store
  %%@kind github external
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
```

- `apps/landing` stays the static site. Its Worker gains a script that runs only for `/api/*`.
- `apps/api` is new: routes, the database, sign-in, publishing.
- `apps/web` gains the library pages, and a `store` module the editor saves through. The editor doesn't know about HTTP.
- The npm package gets nothing. No account code goes in `src/`.

### Data

- `user`, `session`, `account`: whatever the sign-in library needs.
- `project(id, owner_id, name, archived_at, created_at)`
- `document(id, owner_id, project_id, name, markdown, revision, updated_at, deleted_at)`
- `document_revision(document_id, revision, markdown, saved_at)`: at most 20, and at most one for every ten minutes of editing.
- `publication(document_id, public_id, visibility, current_version, fingerprint, height, published_at)`
- `publication_version(document_id, version, keys, bytes, created_at)`

`public_id` is random, so an address can't be guessed or say how many diagrams there are. Every query filters on the signed-in owner, in one place, with a test for each route that somebody else gets "not found".

### How a published page is made

Relay's compiler includes a layout engine and Mermaid's parser. Fifteen connected views take 0.5 to 0.9 s of CPU on a laptop ([measured](agent-tools-hosted.md)). The server doesn't have to run it:

1. The browser has already compiled the diagram for the preview. It sends the source and the prepared drawings.
2. The Worker checks each drawing with the same strict validator a published page uses (`src/payload/`, which refuses unknown fields), and makes the HTML and SVG itself with `src/render/`. Neither imports the compiler.
3. It writes the files to R2 under a new version, then moves the unchanging address to them.

The Worker never accepts HTML or SVG from a browser. The remaining gap is that a drawing might not match its source, which only lets authors misdescribe their own diagram.

Drawings that Mermaid makes (pie charts, mindmaps and three others) are SVG inside the prepared data. The validator checks them too, and this is the part to test hardest.

## Safety

Accepting strangers' content is the largest change here, and most of its cost is running it.

- **Published pages get their own host**, not relay.steamfield.io, so a flaw in one can't reach a signed-in session. Strangers publish here, so OpenStudio's own review says a separate registered domain is the stronger choice. It also keeps an abuse report from affecting steamfield.io. A domain costs about $10 a year.
- **Embedding** allows any site to frame published pages and none to frame the app.
- **Links inside diagrams** can lead anywhere, so published pages mark them `nofollow` and keep the `noopener noreferrer` they have now.
- **Limits:** 1 MB for each document, 500 documents and 50 publishes a day for each account, 60 saves a minute. A switch turns off sign-up, and another turns off publishing, without a deploy.
- **Reports:** every published page has a Report link. An administrator can unpublish any page and suspend an account. Somebody has to answer that mailbox, and today that's the owner.
- **Legal:** Terms, an updated privacy page, and a registered DMCA agent before anybody else can publish.
- **Leaving:** deleting an account deletes its diagrams, published pages and revisions at once, and backups within 30 days.
- **Our own logs** never hold a diagram's text or name.

The site says today that diagrams stay in the browser. That stays true signed out. `docs/getting-started.md`, `docs/agents.md`, `docs/command.md`, `Product.md`, `Apps.md` and the privacy page have to say what saving changes, in the same release.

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
- Better Auth on a Worker with D1 and GitHub sign-in. We haven't confirmed that it supports D1. If it doesn't, use a small OAuth library and our own sessions.
- Validating and rendering the 15-view shop and a mindmap in a Worker: CPU time, memory and size.
- A published page in an iframe in Notion, a WordPress post and a GitHub Pages site.

**1. Save.** Sign in with GitHub, projects, the library pages, autosave, conflicts, Trash, download everything, delete account. Stop if few people who draw something sign in.

**2. Share a link and embed.** Publish, versions, unpublish, the page, the iframe, the SVG address, the separate host, reports, terms and the DMCA agent.

**3. Public pages.** Indexing, social pictures, and Open in Playground on every page.

**4. A gallery,** if there are enough public diagrams, with a person approving what's listed.

## How we'll know it worked

There's no baseline, so these are guesses to argue with. They're measured with counts on the server and not by following people.

| Question | Target, eight weeks after each phase |
| --- | --- |
| Do people want to keep diagrams? | 1 in 10 people who edit a diagram in Playground sign in |
| Do they come back? | 3 in 10 accounts edit a diagram in a second week |
| Is sharing worth it? | 1 in 5 saved diagrams is published |
| Did anybody lose work? | No reports |
| Is it cheap? | Under $10 a month below 5,000 accounts |

## Decisions for the owner

1. **Where it runs.** Recommended: a Worker, D1 and R2 on the $5 plan.
2. **Who can sign up.** Recommended: anyone with a GitHub account. It suits the first audience and makes abuse a little harder. Google and email links can follow, for readers who aren't developers. The alternative is OpenStudio's request-and-approve, which is safer and slows down the thing we want to learn.
3. **The host for published pages.** Recommended: a separate registered domain, bought before phase 2.
4. **One account for Relay and OpenStudio.** Recommended: not now. Keep the account id our own, so the two can be joined later.
5. **Who answers reports.** Phase 2 can't start without a name.
