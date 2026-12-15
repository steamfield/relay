# RFC 003 · Paper task for Mermaid authors

Status: prepared. Three sessions, observations and acceptance remain pending.

## Materials

Use paper or plain text. Give the author a copy of this starting graph for each card. Allocate 20 minutes per session. Explain that a plain viewer means ordinary Mermaid and that the second notation is a paper-only proposal. Keep both cards equally visible and avoid explaining the expected viewer behavior.

~~~mermaid
flowchart LR
  worker[Worker] --> board[Dispatch]
  board --> lead[Lead]
  board --> host[Host]
~~~

- Card A adds an indented line prefix to each Relay command. Start below the graph with «%%@relay 1» and «%%@view dispatch "Dispatch"».
- Card B uses the same commands and order without the prefix. Start below the graph with «relay 1» and «view dispatch "Dispatch"». It is a notation comparison, without an implied Mermaid preprocessing step.

Use the following equivalent reference examples. On Card A prepend «%%@» to each line. Both cards use separate phases for separate hops. Assume links between each example pair. A blocked transfer still needs a link. Its label precedes the word «blocked». Use the reverse direction of an existing link for a reply. An owner is independent of status. An interior occupies a new sibling Mermaid fence.

~~~text
step example "Example"
send client -> inbox "Request" attention
then
send inbox -> service "Deliver"
step unavailable "No capacity"
send client -> service "Busy" blocked
step reserve "Reserve space"
owner cache service
~~~

Give the separate interior stub below. Place the author’s view declaration after the stub graph and marker. Show that a child path uses «view root.target» and inherits the target’s visible title.

~~~mermaid
flowchart LR
  slot[Slot] --> queue[Queue]
~~~

## Read aloud

1. “Show that Dispatch tries Host and is refused. Keep the graph relation in place.”
2. “In a separate step, have Lead answer Worker via Dispatch. Show both deliveries in their actual order.”
3. “After that, show Dispatch holding Host. Mark it so a reader can identify who holds Host independently of its work status.”
4. “Give Host the interior shown on the second sheet.”
5. “Rename the visible Host label to Build box. Keep the interior and all references attached.”
6. “If you paste the result into an ordinary Mermaid viewer, what do you expect to see? Which of your additions disappear or change? Where did the notation slow you down?”

For the second card, reset the starting sheet and repeat the tasks. Alternate A/B, B/A, A/B for the three sessions and record the order alongside the notes. Record a paired attempt before offering corrections. When the author asks a question, record which rule led to it, then give the same clarification on whichever card needs it.

After the scored tasks, ask the author to keep the visible label “style” while repairing the rejected node ID in `style[style]`. Check that the replacement ID, for example `style_id`, also reaches references. Do this after both cards so the repair cannot prime the rename task. Record this observation separately.

## Record after each session

Use anonymous session codes A01 through A03. Capture for each card and task whether the author completed it unaided, corrected it after a prompt, or left it unresolved. Note the first problematic rule, corrections, overlooked prefixes, and prediction for plain Mermaid. Record comments by paraphrase and remove identifying details. Retain task outcomes only, without audio, recordings or participants’ documents.

Score the refusal on the existing Dispatch → Host link, the answer as Lead → Dispatch then Dispatch → Worker, the explicit hold with Host as the resource and Dispatch as holder, a child of dispatch.host, and a label rename that keeps the same «host» ID and child path. For viewer predictions, Card A keeps the two plain graphs but drops the Relay story, ownership and connection between views. Card B has no promised valid Mermaid fallback in the same fence.

If two authors stumble on the same rule, revise that proposal and rerun the affected task. A syntax change also requires rerunning both Mermaid versions on the updated examples.

## Boundary ID exercise

After the scored tasks, show Payments and Retries from [Shop](../../Examples/shop.md). Use two separate edits of the original Retries block. Alternate which comes first. Ask the author to predict what each edit changes before showing the proposed hint.

- Shorten the card provider’s label to `bank[Provider]`. The same provider should remain outside Retries.
- In a hypothetical variant, replace the provider with a local bank file. Start with `bank[Bank file]`. Ask how to make the file an internal part and keep the transfer connected.

Show the hint “`bank` refers to Card provider in Payments. If this is a different part, give it a new ID and update its references.” Ask what the author would change on each sheet. Record whether they keep the first ID and give the file and its send a new matching ID, such as `file`. Record any mistaken split, missed merge or unnecessary edit separately from the scored tasks. No automatic rename.
