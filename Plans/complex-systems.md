# Product feedback on authoring and reading complex systems

29 December 2026 · Product feedback and proposed changes · [Original QA report](complex-systems-qa.md)

## How Relay explains a system today

Relay draws the Mermaid diagrams in a Markdown file. A developer can paste an existing diagram into [Playground](https://relay.steamfield.io/playground/) and see it immediately. Relay also reads instructions written as Mermaid comments starting with `%%@`. They let the author show what happens step by step or put a more detailed diagram inside a part. The Markdown file holds the whole explanation.

Take the [shop example](../Examples/shop.md). A customer wants to know why their order is still open. The overview shows that Payments is waiting for the card provider. An engineer wants to know where the charge waits and who tries again. They open Payments, then Retries, where they find the queue and the worker that calls the provider after one minute. Back takes them to the point they left in the overview. Each diagram has its own playback position.

Relay calls each drawing a **view**. In this example, the author connects separate Mermaid code blocks, or fences, by giving each view a path. In `shop.payments.retry`, `shop` names the overview, `payments` identifies a part on that overview and `retry` identifies a part inside Payments. A reader follows the labels on the drawing. An author working in source has to know those IDs and which parts refer to the same thing across views.

## Why this feedback focuses on authoring

The [reader experience](../specs/2026-12-14-nested-diagrams.md) already lets someone explore several levels without losing their place. The hard part in QA was getting an existing system into that form and keeping it correct after an edit. Playground could edit a view once it existed. The command line and the local Model Context Protocol (MCP) server could check the document, draw individual views and rename parts. The person or agent still had to divide the system and reconnect it by hand.

**Make it possible to split a system into connected diagrams while looking at the drawing.** Give authors a way to start with an overview and add detail inside a part. Give someone who already has a crowded Mermaid diagram a way to select parts and move them into a subsystem. An agent should be able to make the same edits and show the same changes for review.

The author decides what belongs together and what the reader needs to see. Relay should handle the view paths, connections and placement of the Markdown fences. A reviewer should be able to follow a link straight to the result, even when the result is a particular step three levels down.

The controls and success rules proposed below are open for review, including changes that could break existing callers. Use the [large systems guide](../docs/large-systems.md) for the syntax that works today and the [example documents](#example-documents) to reproduce the findings.

## What changed when we split the checkout diagram

In the [flat checkout example](#flat-checkout), try to find out what happens after Shipping exhausts its retries. On a 390 px screen the drawing opened partway across a 1,084 px map. Some group names and link labels were offscreen. Relay recommended moving parts into diagrams of their own. The author had to work out how.

The [order system](#order-system-and-rollout) shows what worked better. Six parts explain why an order is on hold. Open Payments for the exchange with the bank, Orders for the records it keeps, or Dispatch for what happens after the third failure. Each of those four drawings fit a 328 px column. I chose a subset of the business process and rewrote it by hand. That took out infrastructure detail. A tool that splits the original must account for everything it moves.

This was one QA pass over 28 synthetic inputs. It gives us reproducible failures and some ideas to test with authors. We haven't measured how many people struggle with nesting or whether the proposed controls help. The [existing reader task](../specs/2026-12-14-nested-diagrams.md#decision-test) already asks people to find the retry worker and get back. Give authors an equally concrete task.

## Reproduce the findings

Copy the contents of an [example block](#example-documents) into [Playground](https://relay.steamfield.io/playground/) or save it under the filename shown. Keep the inner Mermaid fences. For the four-view `system.md`, stop before the **Rollout** heading in `rollout.md`.

QA used the live site in Chromium 152 at desktop and resized phone widths. The deployed revision was unknown. Keyboard checks used a desktop browser. Physical phones and screen readers still need a separate pass. The CLI and the four MCP tools ran locally on Node 24.21.0 with Relay 0.2.0 built from `7711d028`.

From the repository root, `npm run build:cli` builds the command. Substitute `node dist/cli/relay.js` for `relay` below. For MCP, start that command with `mcp` in a stdio client and pass the full file text as `markdown`. The [agent guide](../docs/agents.md) has the local setup. On the QA date, `npm view @steamfield/relay version` and `npx -y @steamfield/relay mcp` both returned E404 outside the checkout. Track a clean install under [public release](public-release.md).

## 1. Add detail to an overview

**Try it.** Paste just the first fence of `system.md`. Explain the conversation inside Payments using Checkout and Card network from the overview. Then paste the completed four-view document, open Payments and choose **Edit this view**. Compare the work of creating that view with the work of changing a message once it exists.

**Where the author gets stuck.** Views lets a reader open an existing diagram. The editor can isolate its source. Creating the first one requires knowing that a separate fence belongs next to the parent, that `commerce.pay` uses the ID behind the label Payments, and when a participant reuses an outside part. The [VS Code snippet](../docs/vscode.md#write-and-fix-a-diagram) gives an example. It still leaves the author to connect it to this file.

In the full `system.md`, move `%%@relay 1` and `%%@view commerce.pay` on lines 33 and 34 just after `p-->>api: Paid`. Playground pointed to line 45 and asked for settings before the story. The other three views remained available, but **Download Markdown** was disabled along with export. The error location helped. Losing the ability to save the unfinished source made recovery harder.

### The author experience

1. Select Payments in the drawing or the **Views** outline. In an editor, offer **Add diagram inside Payments** on parts that can contain a diagram. Keep reader navigation free of editing controls. An author using only the keyboard can do the same work in the outline.
2. Ask what they want to explain. Offer **What’s inside** for a flowchart, **Who talks to whom** for a sequence, **What stages it goes through** for states and **What it stores** for tables. Show the Mermaid type alongside each choice and make the remaining supported types available.
3. Open a draft under **Order processing / Payments**. Offer Checkout and Card network by name, with their source view. Let the author insert them and supply the actual messages. A blank draft makes no claims about what the bank does.
4. Show the drawing beside the local source. Offer the parent for context and the full document for review. Applying adds the necessary declarations in the right places and keeps Payments open. Cancel leaves the document unchanged. Undo reverses the whole operation.
5. If Payments already has a diagram, open it for editing. If the author makes a mistake, keep the draft downloadable and distinguish the last good drawing from the current source. A repair for misplaced settings should move both lines together or show exactly where both belong.

Derive the outline from the Markdown. Show parts that can take a diagram, the views that already exist and the current selection. Preserve the author's cursor in the full document until they ask to reveal source. In an editor with an open file, reject a stale edit and let the author compare with the newer file.

Repeat with plain Mermaid. Take the first fence, delete every line starting with `%%@` and keep the closing fence. When the author adds Payments, Relay should propose a stable ID for the overview and preview both changes together. Reopen the file after inserting an unrelated diagram above it. Payments should still open from the right overview.

### Make identity visible

In Payments, Checkout belongs to the overview. Processor belongs to Payments. Show that distinction before the author types an ID. Let them choose **Use an existing part** or **Create a local part**. When names repeat, include the path and source location. A table called Orders may describe a record kept by the Orders service. A shared spelling alone gives no reason to merge them.

Relay should handle the [current sharing rules](../docs/large-systems.md#show-how-an-inside-connects-to-the-outside), including explicit references across diagram types where allowed. If a choice cannot be expressed safely, say why before applying it. Keep the existing rename behavior. In QA, renaming `commerce.db` to `store` updated the story, child path and rollout reference to `commerce.store.ATTEMPT`. A collision was refused.

## 2. Split a diagram that already exists

**Try it.** Paste `dense.md`, switch to Phone and trace Shipping through the retry queue to Dead letters and back to the event stream. The CLI reported repeated group membership on nine lines and changed the left-to-right layout to vertical. MCP reported 1084 × 1667 for both layouts. Try to move only Shipping, Retry queue and Dead letters into Dispatch while keeping the outside connections intact.

**What should happen.** The warning should offer **Extract into subsystem**. Authors should also be able to start it from a selection in the outline or the drawing, even if there is no warning. Preview the overview and the inside together before changing the source. Show how each connection crossing the selection will read.

| Connection in the original | Overview after extraction | Inside Dispatch |
| --- | --- | --- |
| Event stream feeds Shipping | Event stream feeds Dispatch | Event stream still feeds Shipping |
| Shipping to Courier, labeled Dispatch | Dispatch to Courier, labeled Dispatch | Shipping to Courier, labeled Dispatch |
| Shipping reports Fulfilled to Checkout | Dispatch reports Fulfilled to Checkout | Shipping reports Fulfilled to Checkout |
| Dead letters sends Replay to Event stream | Dispatch sends Replay to Event stream | Dead letters still sends Replay to Event stream |

Dispatch stays in Background work. The Failed, Backoff and Exhausted links stay inside Dispatch. The two directions between Event stream and Dispatch matter. Losing Replay would change what an operator thinks is possible. Let the author review the repeated word “Dispatch” on the courier link. Preserve the original label unless they change it.

Keep each part in its original group and write new connections between groups outside the group declarations. Explain that repair in the membership warning. Existing warnings on untouched lines can remain. Show which warnings the edit introduced or resolved.

**Start with static flowcharts.** Show a Markdown diff and account for each original part and link, including parallel links, direction, labels and groups. Keep unrelated prose and fences untouched. Leave the author's original available until the replacement checks out. Reopening the saved Markdown must recreate the same hierarchy without editor state.

When an edit changes meaning, stop at the decision. For example, a story step may send a message between two parts that would disappear inside Dispatch. Ask what the overview should say, or decline that extraction with the step and line that need attention. Never discard the step, collapse distinct links silently or guess that two stories describe the same instant. Apply the same rule to existing children, shared references and plan tasks. Offer moving an individual part and expanding a subsystem back into its parent once those cases are safe.

## 3. Help readers follow a route

**Try it.** In [regional failover](#regional-failover), find where a request enters, where it normally goes and how it reaches West. The 20 parts and 34 links passed without findings. In the wide drawing Clients appeared partway down, Global traffic manager near the bottom and the primary route ran around the right edge to East at the top. The compact drawing measured 878 × 1837.

**Expected.** Give the entry point and the marked main route priority in the first readable view. Selecting the traffic manager should distinguish incoming requests, the normal route to East and the failure route to West. Let the reader follow a connection one hop at a time, keep the previous hop visible and clear the selection without losing their place. Give keyboard users the same choices. Where a part also opens a diagram, keep **Explore inside** distinct from inspecting connections.

On a narrow screen, show where the reader is and which connections continue offscreen. Offer a way to see the whole map and return to readable text. Give the author specific feedback about the actual space required. In QA a 311 px Orders drawing reported `scrolls: false` against a 328 px allowance. A 320 px screen left only 288 px after margins. Report the assumed usable width and let authors check the intended column.

**Keyboard failure.** In `system.md` at 320 × 640, choose Preview, keep the timeout poster at 100%, open Views, press Escape and Tab through the map. Repeat with Shift+Tab. The playback panel covered focused controls including Explore Payments and Show full map. Enter still opened Payments. At 390 × 844 the Orders, Dispatch and full-map controls were visible when focused. A focused control must scroll fully into view, even if playback controls have to move. Back should return to the originating control and paused moment.

## 4. Keep editing and sharing tied to the reader’s place

### Following a plan task can target the wrong source

1. Run `relay link rollout.md` and open the URL at 1536 × 960. Use **Contents** to jump to **Safe payment retries**. Click **Changes ATTEMPT in Orders** on the first task.
2. Orders opens with ATTEMPT marked. The toolbar still says `rollout`. Choose **Edit this view**. The editor opens the Gantt chart. Cancel.
3. Use Contents again and follow **Changes Review in Dispatch**. Repeat Edit and Cancel. With Dispatch visible, download the SVG. The file was named `rollout-poster-light-compact.svg` and contained the plan's three tasks.
4. As a control, open Orders directly from the overview, add a field, apply and export. The SVG contained the edited table.

**Expected.** As soon as a destination opens, the toolbar, edit target, source reference, copy action and SVG should agree on that destination. Keep the task as the return destination. Returning should restore the plan and the task that led there. If the selected view is still updating, wait or explain why the action is unavailable.

### A shared result can tell the opposite story

**Try it.** Call MCP `draw_diagram` twice with `system.md`. Request `view: "commerce"`, `step: "paid"`, `theme: "transit"`, `mode: "dark"` first. Then request `view: "commerce.pay"`, `layout: "phone"`. The pictures were correct. Both links were identical. In a fresh Playground session the paid result opened on “The bank timed out. Do not ship.”

The [current link](../Apps.md) deliberately carries the document. Keep that option. Make the default link returned with a requested picture open the selected view and settled step, paused. In Playground, name the destination before copying, for example **Link to Payments** or **Link to Paid**. Keep the connected context available and explain which source and comments travel in the link. Make the distinction between where a link opens and what it contains explicit.

Let layout adapt to the recipient. Offer appearance as an explicit choice when visual review matters. If a target goes missing, say which view or step could not open and offer its nearest surviving parent. A fallback must never present a different outcome as the one requested.

For a deeper acceptance check, open [Shop](../Examples/shop.md), then Payments, then Retries. Share the `attempt` step. A fresh browser should open on the paused retry worker sending the charge, with Payments and Shop reachable through the breadcrumb. The sender's browser should still return to the precise moment they left in Shop.

### Make alternative outcomes discoverable

Open Payments in `system.md` and play to completion. The overview advertises seven messages. The player completes six because the other branch contains the seventh. Show “6 of 7 messages on this path” and name the chosen branch before playback. Today authors can [choose a branch in source](../docs/author-guide.md#sequence-diagrams).

Test whether readers want to compare “Approved immediately” and “Timeout, then recovery” on the same architecture. Let authors define the alternatives and readers pick and share one. Keep stories independent across views unless the author explicitly connects events. Validate this need before extending the language.

## 5. Let an agent tell what it actually delivered

Ask an agent to “move the retry handling inside Dispatch, keep the replay path and send me a link to review it.” The [four MCP tools](../docs/agents.md#connect-an-app-over-mcp) can explain the language, check a document, draw a view and rename a part. Today the agent has to reconstruct the hierarchy and rewrite the fences itself. A successful check alone gives it too little evidence to say the job is done.

### Reproduce the ambiguous results

Use the [small inputs](#small-inputs) below. These findings concern the difference between accepting a document, producing a picture and sharing everything the author asked for.

| Try | Observed in QA | Expected behavior |
| --- | --- | --- |
| Send only the second fence of `partial.md` to MCP `draw_diagram`. | A syntax warning, `valid: true`, no diagrams and text only. A plain 61-part chain produced the same outcome with a limit warning. | Report that the requested picture failed. Include the offending line and repair even when the document policy allows warnings. |
| Run `relay link partial.md` and repeat with `--json`. Compare with linking the first fence alone. | Text warned that one diagram was omitted. JSON returned `ok: true` with no omission field and empty stderr. The JSON matched the first fence alone byte for byte. Playground disabled Copy link. | Give every caller the same accounting. Require an explicit choice to share only the usable drawing. |
| Run `relay check --strict mixed.md`, then create a link via CLI and MCP. Paste the same file into Playground and copy a link. | Strict checking passed. Playground displayed the architecture and C4 blocks as source. The link contained just the flowchart. The confirmation gave no count. | Say “1 of 3 diagrams can be shared.” Identify both skipped types and lines. Keep the original source available. |
| Send the body of the first fence in `partial.md` without backticks to Playground and MCP `check_diagram`. | Playground drew it. MCP reported no diagrams found. | Accept a single bare diagram where unambiguous, or show the exact fenced replacement. Avoid guessing inside a prose document. |
| Call `draw_diagram` on `multi.md` and request the second diagram. | Both paths were `diagram`. The selector `line 8` drew East to West. | Return a usable selector for each result and document it in the tool. Ask which one when an explicit name is ambiguous. |

### What should change, even if callers have to migrate

**Separate policy from output.** Preserve the ability to check a mixed repository where another renderer handles some fences. Report each fence's location, type, outcome and findings. Report the requested view, step, image availability and link destination separately. Screens and tools should agree on what was included. Return the URL as a structured value. A caller should never have to parse prose to discover missing work.

**Change the success rules.** A request for a specific drawing fails if that drawing is absent. A request to share all diagrams fails by default if some would disappear. Offer a clearly labeled partial share with an explicit list of omissions. A user who chooses a single view still needs its parent context. Tell them which other views are included before they share it. Keep unrelated prose out of document links.

**Give agents the same edits as people.** Let the CLI, authoring API and MCP inspect the hierarchy, list outside connections and propose the same add, extract and rename operations as the editor. Return the proposed Markdown change, affected views and any unresolved decisions. An agent can compare both drawings, recheck references and pass the human a focused link. Preserve MCP's current boundary of accepting and returning text without writing the caller's files.

Version incompatible result formats and document how a caller that previously read `valid` or `ok` should decide whether to publish. Prefer the right default even when scripts need updating. Keep old document links readable. For existing Markdown, preserve separate fences and [inline diagrams](../docs/large-systems.md#keep-a-short-exchange-in-the-same-fence) where possible. Default new views to separate fences for portability. If an edit requires conversion, show the change before applying it.

## Suggested order and acceptance checks

Use the [phone checks and daily-use trial](README.md#open-work-in-order) to reproduce the failures now. The larger authoring work below is a proposal. These targets are for a small pilot and have no measured results yet.

| Order | What to deliver | How to judge it |
| --- | --- | --- |
| 1 | Fix the active view, hidden focus and incomplete output reporting. Make links to a view or step reliable. | Repeat both plan jumps and the return by pointer and keyboard. Every edit and export matches the visible target. A fresh browser opens Paid on Paid. All omitted fences are accounted for in text, JSON and MCP. |
| 2 | Add an editable outline, Add diagram inside, local editing and existing-part selection. Give agents the same operations. | Give five Mermaid authors the first fence of `system.md` and the exchange to describe. At least four add Payments unaided, reuse Checkout and Card network, rename the visible label and reopen the saved system without consulting the language guide. |
| 3 | Extract a static subsystem and help readers follow connections. | Give the flat checkout task to the same authors and an agent. At least four authors finish unaided. Every accepted edit preserves all four boundary connections and the retry loop. Cancel and Undo restore the original source. The agent either returns a checked, complete change or identifies the exact decision blocking it. |
| 4 | Test whether named scenarios, moving parts and expanding a subsystem solve the remaining work. | Ask readers to compare immediate approval with recovery and share the right outcome. Ask authors to move the queue again after review. Record wrong turns and manual repairs before choosing which operation to build next. |

For readers, run the [Shop navigation task](../Product.md) at article and phone widths. Four of five should find the queue, retry worker, delay and closing event and get back within 90 seconds. Add a separate first-time task with regional failover. Give readers 30 seconds to find where requests enter, the normal route and the route on failure. Aim for four of five readers answering all three questions correctly. Record the first wrong turn. A hidden keyboard target fails regardless of time.

Keep the [existing limits](../docs/limits.md) for this work. The 60-part, 100-link test rendered all routes and correctly rejected link 101. The 20-part example already exposed the reading problem. Higher limits, cloud accounts and a freeform canvas can wait.

## Example documents

Copy the contents of each block as Markdown. The flat examples intentionally retain the layouts and diagnostics observed during QA.

### Order system and rollout

`rollout.md`

````markdown
```mermaid
flowchart LR
  app[Storefront] --> api[Checkout]
  api --> pay[Payments] --> bank[Card network]
  api --> db[(Orders)]
  api --> work[Dispatch]
  %%@relay 1
  %%@view commerce "Order processing"
  %%@poster timeout
  %%@step buy "Reserve the order"
  %%@send app -> api "Buy"
  %%@then
  %%@send api -> db "Reserve"
  %%@step timeout "The bank timed out. Do not ship."
  %%@send api -> pay "Charge"
  %%@then
  %%@send pay -> bank "Authorize" blocked
  %%@state api waiting "On hold"
  %%@step paid "Payment confirmed. Release the order."
  %%@send bank -> pay "Approved"
  %%@then
  %%@send pay -> api "Paid"
  %%@then
  %%@send api -> work "Dispatch"
  %%@state api done
```

```mermaid
sequenceDiagram
  participant api as Checkout
  participant p as Processor
  participant bank as Card network
  %%@relay 1
  %%@view commerce.pay
  api->>p: Charge with order key
  p->>bank: Authorize
  alt No response
    p-->>api: Pending
    loop Retry until known
      p->>bank: Look up key
      bank-->>p: Status
    end
  else Approved
    bank-->>p: Authorization ID
  end
  p-->>api: Paid
```

```mermaid
erDiagram
  ORDER ||--o{ ATTEMPT : has
  ORDER ||--o| SHIPMENT : releases
  ORDER {
    int id PK
    string status
  }
  ATTEMPT {
    int order_id FK
    string key UK
  }
  %%@relay 1
  %%@view commerce.db
```

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Shipping
  Shipping --> Retry : Carrier offline
  Retry --> Shipping : Try again
  Retry --> Review : Third failure
  Shipping --> Delivered
  Delivered --> [*]
  %%@relay 1
  %%@view commerce.work
```

# Rollout

Which change makes retry safe?

```mermaid
gantt
  title Safe payment retries
  excludes weekends
  %%@relay 1
  %%@view rollout
  %%@changes keys commerce.db.ATTEMPT
  %%@changes lookup commerce.pay.p commerce.api
  %%@changes review commerce.work.Review
  section Payments
  Enforce unique order keys :keys, 2027-01-04, 5d
  Add status lookup :lookup, after keys, 3d
  section Operations
  Train manual reviewers :review, after lookup, 2d
```
````

### Flat checkout

`dense.md`

````markdown
```mermaid
flowchart LR
  subgraph edge[Public edge]
    web[Storefront] --> gw[API gateway]
    mobile[Mobile app] --> gw
    gw --> auth[Identity]
  end
  subgraph core[Order processing]
    gw -->|Submit order| api[Checkout]
    api -->|Reserve| stock[Inventory]
    api -->|Authorize| pay[Payments]
    api -->|Commit| db[(Orders)]
    db --> out[Outbox relay]
    out --> bus[Event stream]
    pay -->|Authorize| bank[Card network]
    bank -.->|Webhook| gw
    gw -->|Status update| pay
  end
  subgraph jobs[Background work]
    bus --> ship[Shipping]
    bus --> mail[Receipts]
    bus --> audit[(Audit log)]
    ship -->|Dispatch| carrier[Courier]
    ship -->|Failed| retry[Retry queue]
    retry -->|Backoff| ship
    retry -->|Exhausted| dead[Dead letters]
    dead -->|Replay| bus
    ship -->|Fulfilled| api
    pay -->|Refund| bus
  end
  stock --> items[(Stock ledger)]
  mail --> smtp[Email provider]
  %%@relay 1
  %%@view commerce "Order processing"
```
````

### Regional failover

`battle.md`

````markdown
```mermaid
flowchart TB
  user[Clients] --> dns[Global traffic manager]
  subgraph east[East region]
    a[Ingress East] --> ax[Order service East] & ay[Catalog East]
    ax --> ac[(Redis East)] & adb[(East writer)] & aq[Outbox East]
    ay --> ac & adb
    aq --> aw[Workers East]
  end
  subgraph west[West region]
    b[Ingress West] --> bx[Order service West] & by[Catalog West]
    bx --> bc[(Redis West)] & bdb[(West standby)] & bq[Outbox West]
    by --> bc & bdb
    bq --> bw[Workers West]
  end
  dns ==> a
  dns -.->|On failure| b
  adb -->|Replicate| bdb
  bdb -.->|Reconcile| adb
  aq -->|Mirror| bq
  aw & bw --> payment[Payment processor] & audit[(Audit store)]
  payment -->|Notify| dns
  ax & bx --> auth[Identity]
  ax & bx & aw & bw --> telemetry[Monitoring]
  telemetry -->|Drain| dns
  %%@relay 1
  %%@view failover "Regional failover"
```
````

### Small inputs

`partial.md`

````markdown
```mermaid
flowchart LR
  a --> b
```
```mermaid
flowchart LR
  api[Gateway] --> db[(Orders)
```
````

`mixed.md`

````markdown
```mermaid
flowchart LR
  a --> b
```
```mermaid
architecture-beta
  service db(database)[Database]
  service api(server)[API]
  api:R -- L:db
```
```mermaid
C4Context
  Person(customer, "Customer")
  System(app, "App")
  Rel(customer, app, "Uses")
```
````

`multi.md`

````markdown
```mermaid
flowchart LR
 a[North] --> b[South]
```

# 2

```mermaid
flowchart LR
 a[East] --> b[West]
```
````
