# Diagram source · v1 implementation target

Use a `mermaid` fenced code block in Markdown. Pass just its contents when using JavaScript. The graph comes first. Optional instructions follow as full-line comments. Relay owns the meaning of `%%@` in selected blocks. It does not change the Mermaid specification.

## A complete example

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]

  %%@relay 1
  %%@poster waiting
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@state api running
  %%@step waiting "The API waits for the store"
  %%@send api -> jobs
  %%@state api waiting "Awaiting write"
  %%@state jobs running
  %%@step saved "The store confirms the write"
  %%@send jobs -> api "Saved"
  %%@state jobs done
  %%@state api done
```

To show a second attempt, insert this step immediately before `saved`. The store continues running. The change does not create a second store or a second path.

```text
  %%@step retry "The API retries the same write" for 4000ms
  %%@send api -> jobs
  %%@state api waiting "Second attempt"
```

## Supported graph language

The first version promises this subset. It makes no claim of general Mermaid compatibility. The [upstream flowchart syntax](https://mermaid.js.org/syntax/flowchart.html) is the reference for the shared forms.

| Form | Contract |
| --- | --- |
| `flowchart LR`, `graph TD` | Required first meaningful line. Allow `LR`, `RL`, `TB`, `TD` and `BT`. Treat `TD` as `TB`. Respect reading direction on wide layouts. |
| `api`, `api[Orders API]`, `api["Orders API"]`, `api(Orders API)` | A bare ID creates or references a service. One explicit declaration can supply its name, including inline. Later references use the ID. Default title is the ID. Parentheses request rounded corners. |
| `db[(Orders)]`, `pick{Available?}` | Store and decision. Keep their meanings distinct when styled. |
| `a --> b`, `a -->\|lookup\| b`, `a --> b --> c` | Directed links. Also accept `a -.-> b` as a dotted connection. Its dashes carry no implied timing. Each hop may have one plain label between vertical bars. A chain expands left to right. |
| `a ==> b`, `a ==>\|write\| b` | Directed thick link with the same resolution, label and chaining rules as a solid link. Preserve its authored weight in the graph. |
| `subgraph local[Your laptop]` followed by lines and `end` | One level of named groups. Declare members inside before referring to them outside. No links to the group itself. |
| `%% ordinary comment` | Ignore a full comment line. Blank lines and surrounding horizontal whitespace are immaterial. |

Use one statement per line. Match case. Normalize CRLF before parsing and retain original source offsets. IDs match `[A-Za-z][A-Za-z0-9_]*`. Reserve `end`, `subgraph`, `graph`, `flowchart` and `direction`. Require whitespace around connectors. Node and group IDs share a namespace. Each node belongs to at most one group. Directed cycles are valid. Reject self-links and duplicate links in the same direction. Opposite directed links are distinct.

**Portable IDs.** Additionally exclude `style`, `linkStyle`, `class`, `classDef`, `interpolate`, `click`, `call` and `href` as node IDs. Exclude `default` and `interpolate` as group IDs. Match the exact spelling only. These [graph restrictions](evidence/003/README.md#keyword-retest) leave display labels and Relay-only names such as step IDs available. Some labeled declarations parse but a later bare reference loses the connection. A marked block or direct compiler call reports `E_UNSUPPORTED` on the offending ID. Suggest a free ID and update all references together, including interior paths. For example, `style_id["style"]` keeps the label. Never rename silently. In plain opt-in mode warn and leave the original block to the host’s fallback.

**Portable graph labels.** A rectangular node can keep `@` by quoting its label, as in `a["team@dev"]`. For v1, treat bare `@` in node, edge and group labels and parentheses in group titles as outside the portable subset. Quoted group and edge labels are also outside this subset. In marked or direct input report `E_UNSUPPORTED` at the label. Suggest the quoted rectangular form where applicable, otherwise suggest a plain name such as `App US`. Never silently change a shape or label. These restrictions concern graph syntax. Relay commentary stays plain text. See the [cross-parser cases](evidence/003/README.md#cross-parser-cases).

Titles, labels and details are nonempty single-line plain text. Disallow control characters, HTML, entity escapes and Markdown formatting syntax that would change the visible label in Mermaid. Bare labels exclude delimiters, quotes and backticks. Quoted rectangular labels permit brackets. Directive strings use double quotes with `\"` and `\\` escapes only. A string containing only whitespace is empty.

Excluded graph forms include frontmatter, directives such as `%%{init}%%`, class and style rules, click actions, edge IDs and attributes, implicit multi-edges with `&`, custom icons, nested groups and other diagram families. Preserve unsupported diagrams for their existing renderer when unselected. In selected input, report the first unsupported construct and offer a concrete alternative. Never silently discard meaning.

### Route emphasis

For a static graph containing `==>`, emphasize only those explicit links. Without any, automatic emphasis is allowed only when the **entire** graph forms a single directed chain of at least two nodes with exclusively solid edges. Check connectivity, a unique start and end, and one incoming and outgoing edge per interior node. Branches, joins, cycles, dotted paths and disconnected graphs stay neutral. Source order, route length and labels never decide importance. Layout may align a branch without giving it semantic weight.

In a story, reserve heavy ink for active ownership, always paired with a lock and holder. Keep authored `==>` in the source and use it as an alignment preference only. Draw it at resting weight until an actual hold exists. Explain this distinction in the author guide. Adding a story must never fabricate a hold. An ordinary Mermaid viewer still sees the authored thick edge.

## Story language

Each line begins with `%%@` immediately followed by the command. Arguments are separated by spaces or tabs. A simple graph needs no commands. If commands appear, `%%@relay 1` appears once after the graph and before any other command. Graph statements cannot resume. Ordinary comments and blank lines remain legal.

| Command in source order | Meaning |
| --- | --- |
| `%%@relay 1` | Opt in to version 1. A valid graph followed by only the marker renders statically. Unknown or missing versions fail. |
| `%%@view shop "Shop"` or `%%@view shop.orders` | Optional, once immediately after the marker. See [view declarations](#view-declarations). |
| `%%@summary "One sentence"` | Optional plain-language overview, at most once. Always include a generated text inventory of relations as well. |
| `%%@kind id worker` | Optional kind for a rectangular, rounded or bare node, once per node. Choose `service`, `client`, `worker`, `queue`, `host`, `gateway` or `external`. A kind controls design, never scheduling. |
| `%%@subtitle id "Short context"` | One stable secondary line on any node, such as a command, role or deployment region. |
| `%%@rows id a b c` | Add an ordered status summary to a rectangular or rounded node. Name one to six distinct direct neighbors of any kind, once per summary node. Each row mirrors the neighbor’s name and current state. The list is explicit so a large graph can highlight just the relevant peers. |
| `%%@same id shop.stripe` | The part `id` here is the part at that path in an earlier view, once per node. Works on a node of any shape. See [borrowed parts](#view-declarations). |
| `%%@poster stepId` | Optional, once. Choose a named step's settled outcome for the initial still. Default to the first step. A poster without a matching step is an error. |
| `%%@step id "Caption"` | Start a step. The next step or end of input closes it. IDs follow the node spelling rules in a separate, unique namespace. A caption alone is a valid reading pause. |
| `%%@step id "Caption" for 4000ms` | Optional total step duration in whole milliseconds, 1500 through 15000 inclusive. Default 3200 ms. |
| `%%@send a -> b` | Always write sender first. Prefer the declared edge from a to b. If only the opposite edge exists, travel back along it. Require a link between the two. |
| `%%@send a -> b "Question" attention` | An optional label names this transfer. An optional tone after a label can be `attention` or `blocked`. Attention marks a delivered request requiring notice. Blocked means an unsuccessful attempt at the receiving end. Neither changes a node by itself. |
| `%%@then` | Start the next group of simultaneous actions in this same step. Keep the caption and one index entry. |
| `%%@owner resource caller` | Show who holds any connected resource. Requires an unowned node and a link in either direction. `%%@owner resource -` releases an existing hold. Ownership is independent of work status. |
| `%%@state id waiting "No host free"` | Set state and optional detail. Choose `idle`, `running`, `waiting`, `done` or `failed`. Omitting detail clears the previous detail. |

### Reading order and validation

Metadata (view, summary, kinds, subtitles, rows, borrowed parts and poster) precedes all steps. Commands after a step heading belong to that step until the next heading or end of source. A step has one to four phases separated by `%%@then`. A single phase may be a caption-only pause. In a multi-phase step every phase must send at least one message. Reject empty, leading, trailing or consecutive separators.

All sends in a phase start together. Allow one traversal per physical link, one state write and one independent owner write per node per phase. Reject duplicate writes even if equal. Opposite directed graph edges count as two distinct links. Use the declared direction first, including for owner-to-resource routes. Releasing a hold clears only the owner. To transfer ownership, release and acquire in order. Only nodes targeted by owner commands display a free or held indicator. A blocked attempt can coexist with a state change, such as a caller entering Waiting, but cannot grant the attempted resource to that caller in the same phase.

Resolve all references, including the poster, before playback. Unknown IDs never create nodes. Validate ownership against the preceding phase and reject holding oneself. Rows display only a neighbor's name and state, never its own rows. Row order does not reorder the graph. The renderer derives rows and owner labels on every snapshot, including after renames.

## Time and state

1. Initialize each node to idle, no detail and no owner. Show a status row only on nodes with authored state writes or referenced by a summary. Subtitles stay constant.
2. At step entry change the caption and clear prior step cues. Start the first phase. Each sending phase lasts 700 ms. Hold its incoming snapshot through travel, then apply its state and ownership writes atomically. The next phase starts at that instant. A single phase without a send settles immediately.
3. The step settles on its last arrival. Default duration is the greater of 3200 ms and total travel plus 1500 ms. An explicit duration includes travel and must leave at least 800 ms to read the outcome. Reject shorter values with the computed minimum. Each phase begins as the preceding one ends.
4. Keep completed direction and result cues through step end. On a repeated link the latest traversal takes over its mark. Preserve all transfers in order in the step description, including intermediate state changes. A named step plays from its start through its last arrival and pauses there. Its final result and ordered description match direct inspection, poster rendering and reduced-motion selection, which skip travel.
5. Intervals include their start and exclude their end. At the exact end of the story keep the final outcome. No earlier playback is required. The optional loop hold belongs to the player.

For the checkout example, `waiting` begins at 3200 ms. At 3899 ms the API is running. At 3900 ms the store is running and the API is waiting. At 6400 ms the packet heads back to the API. At 7100 ms both read Done. Playback ends at 9600 ms. Inserting `retry` moves the final step's start to 10400 ms.

## Selecting Markdown blocks

The default transform claims `mermaid` blocks with a standalone `%%@relay` command, including malformed versions so authors see the error. Before passing through any unmarked `mermaid` block, check for a standalone known Relay command such as `%%@view`, `%%@step` or `%%@send`. If present, return `E_SYNTAX` at the first such line with the suggested marker, even if the marker was misspelled. Match exact command names followed by whitespace or end of line. Ordinary prose comments and unknown comment prefixes alone remain untouched. This check precedes both selection modes. A site can also opt into plain `graph` and `flowchart` blocks in `mermaid` fences. In that mode, leave an unmarked flowchart using recognized unsupported syntax with the existing renderer and issue a positioned warning. Fail malformed selected source. A marked diagram always fails on unsupported syntax. Never send a marked story to another renderer as error recovery. Run the transform before the site's ordinary Mermaid renderer. The direct JS compiler always treats its input as selected.

For example, an otherwise valid `a-->b` lacks Relay’s required spaces. Leave an unmarked block alone in marker-only mode. In plain opt-in mode warn and pass it to the ordinary renderer, or keep escaped source when none is installed. In a marked block or direct compile return `E_UNSUPPORTED` and suggest `a --> b`. A missing endpoint (`a -->`) is malformed and fails when selected. A recognized orphan command always takes precedence. Distinguish known outside-subset syntax from malformed input before the host decides what to do.

### Selection by host

Keep one source format. The standalone reader, Playground document view and dedicated Relay editor preview opt into supported plain flowcharts. Remark builds use marker-only by default. The [VS Code side preview](Apps.md#3-work-in-vs-code) uses the standalone reader policy. Relay leaves the standard preview to its existing handlers. A reader without a Mermaid handler preserves unrelated diagrams as escaped code. A host with a handler passes them through once. Interactive previews isolate a selected error to its block. A site build fails on that error.

Only a real fenced Markdown code block with `mermaid` as its first info word qualifies. Use the host parser’s positions for backtick and tilde fences, nested lists and quotes. Ignore inline code, indented samples and apparent fences nested inside longer literal examples. In an interactive draft, flag an unclosed selected fence at its opening line and preserve the source through end of input. A build rejects that selected fence. Do not invent a closing delimiter.

Only Playground accepts a bare graph as a paste shortcut. Source beginning with a graph header can be tried as a complete graph. On ambiguous input keep the original text and offer a document view. A document's ordinary prose must never be replaced on a guess. [Apps](Apps.md) defines copy and export behavior.

## Interoperability checks

For the full checkout block, stories A, B and C and the three flowcharts in the [mixed document](Examples/relay-walkthrough.md), the local Mermaid 11.16.1 and 12.4.1 parsers returned matching node IDs, labels, shapes, ordered edges, edge labels and group membership with and without the `%%@` lines. Both versions also recognized the untouched sequence diagram in that file. That check covers graph interpretation only. Test visual output and the actual target Markdown host before declaring support for a particular integration.

## Diagnostics and limits

Return a stable code, a one-based source range, a short message and a repair. For example, changing `jobs` to `store` in the example graph alone should flag `jobs` in the first affected send with “Unknown node ‘jobs’. Use ‘store’ or declare ‘jobs’ in the graph.” Offer a specific replacement only when unambiguous. Otherwise list the available IDs. Reference the original declaration in duplicate errors.

| Condition | Code | Recovery |
| --- | --- | --- |
| Missing, non-string or blank source, invalid option types | `E_INPUT` | Provide a graph string and valid options. |
| Broken label, malformed command, unexpected order or missing marker | `E_SYNTAX` | Show the expected form at the offending token. |
| Unsupported feature, version, kind, tone or state | `E_UNSUPPORTED` | Name the supported values or suggest leaving the block with Mermaid. |
| Missing node, group used as a node, missing link or unknown poster or nonadjacent row | `E_REFERENCE` | Point to the matching graph statement or step if one exists. |
| Duplicate ID, overlapping membership, conflicting actions or invalid ownership transition | `E_CONFLICT` | Show both lines. Split concurrent writes into steps. |
| Limit exceeded | `E_LIMIT` | Identify the limit and recommend splitting the explanation. |
| Unreadable layout after documented fallbacks | `E_LAYOUT` | Identify competing labels or paths and suggest a shorter label or smaller graph. |

Proposed limits per block are 32 KiB of UTF-8, 24 nodes, 40 links, six groups, 40 steps and six simultaneous sends per phase. Allow 80 Unicode code points per node or group title, 40 per link label, subtitle, transfer label or status detail, 140 per caption and 300 per summary. Reject empty groups and graphs without nodes. These are bounds on work. Legibility still depends on the layout checks. Revisit the bounds against actual author examples before release.

## View declarations

Use these declarations to connect [nested diagrams](specs/2026-12-14-nested-diagrams.md) in one Markdown document. A standalone diagram needs no view declaration.

Use one metadata line immediately after the marker in each participating fence. See the complete [shop document](Examples/shop.md).

| Declaration | How it resolves |
| --- | --- |
| `%%@view shop "Shop"` | Begin a set of views with root ID `shop` and required display title. |
| `%%@view shop.payments` | The interior of node or named group `payments` in Shop. Inherit its title. |
| `%%@view shop.payments.retry` | Inside Payments, resolve `retry` against that diagram's local IDs. |

Use existing ID and title rules for each segment and root title. One segment requires a title. Longer paths take no title. Dots separate segments and are never part of a graph ID. Views are metadata, independent of steps. Include `view` in missing-marker detection. A single-block compiler can parse a declaration and render the local diagram. Connecting views requires document context.

A root starts a run of sibling fences under one Markdown parent. Allow blank lines. End the run at another root, a block without a view declaration, prose or a change of Markdown parent. Never gather diagrams across an article by matching names. A child needs an earlier parent in that run. Show children in source order. The same root ID may be used in a separate run. Every path extends its parent by exactly one component, making containment acyclic even when the underlying graph has cycles. A group header can own a view while its members still have their own local identities. Ordinary `subgraph` syntax keeps its existing meaning.

**Outside connections.** In a child, reusing the ID of a direct neighbor of the opened node identifies that neighbor at the boundary. For a group, take the union of neighbors outside its membership. Only draw neighbors present in the child source. All other IDs are local. Use a different ID for an unrelated part. For example, `db` in the Orders interior means the store connected to Orders in the parent. Write `localDb[(Orders)]` for a new internal store with the same name. Declare each node explicitly at most once within a block and use bare IDs for later references. Ignore labels for identity. Never copy an edge, status or clock across views. A boundary part can connect again in the next interior. Exclude it from the interior count and from child destinations. Report `E_REFERENCE` on a view targeting a boundary. Qualify ambiguous visible names with role or group in the text equivalent.

**Borrowed parts.** A part that isn't a neighbor of the opened node can still live in an earlier view. `%%@same stripe shop.stripe` says that `stripe` in this view is the `stripe` drawn in `shop`. The path is the path of an earlier view in the same run, a dot and a part ID, and it must lead to the view where the part is local. The local ID may differ from the original's. A borrowed part is drawn like a boundary part, is excluded from the interior count and can't hold a view. IDs that merely match stay separate parts. The command changes nothing in the graph, so an ordinary Mermaid viewer shows the same drawing.

Report `E_REFERENCE` at the path when there is no earlier view, as in a root view, a standalone diagram or a single-block compile. Report it too when the view is missing, later or unavailable, when the part is missing or is a group, and when the part is itself a boundary or borrowed part, naming the path of the original. Report `E_CONFLICT` for the command on a direct neighbor, which already is that part, for the part this view opens, and for a part the view already draws under another ID. Warn with `W_SAME` when an explicit label differs from the original's. The first of these errors makes the view unavailable. If a draft publishes without the view that holds the original, the part is still borrowed, and its path names a view that isn't there.

The [platform fixture](Examples/platform.md) has 23 parts in the root, six inside Orders plus four boundary neighbors, and four inside Payment client plus two boundary neighbors. Use it to test a service and store both called Orders, including label changes. The [shop journey](Examples/shop.md) separately tests playback and sibling jumps.

Report `E_SYNTAX` for a malformed path or misplaced declaration, `E_REFERENCE` at the first unresolved segment, and `E_CONFLICT` at a duplicate destination with both source locations. Suggest placing a detached child immediately after its parent or correcting the relevant ID. A valid root with no children renders alone. Apply the existing per-block and document limits before layout. Resolve paths locally, never as URLs, file names or executable actions.

In a live document, retain an unambiguous child declaration and its span even if its graph body fails. Mark that branch unavailable, link dependent errors to the failed parent and keep later valid siblings. A missing or ambiguous declaration cannot establish a new relationship. Never attach through intervening prose or a new root. A strict build reports the original error. Separate runs with the same root ID always get independent indexes.

Mermaid 11.16.1 and 12.4.1 returned identical IDs, labels, shapes, directed edges and edge labels before and after removing Relay comments in the four shop fences and the three platform fences. Both preserved the platform’s six, four and four thick edges respectively. This only checks the underlying graphs. The navigation harness uses a placeholder parser. Integrated host rendering remains untested.
