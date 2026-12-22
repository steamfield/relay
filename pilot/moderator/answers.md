# Answer key

For the moderator only. Never show this page to a participant. The study server does not serve it.

## R1 ballot key

`pilot/ballots/orders.js` lists the drawings on each ballot and `pilot/moderator/ballots.json` says which tool made each one. Run this from the repository with the ballot number at the end:

```sh
node -e '
const { readFileSync } = require("node:fs")
const orders = new Function(readFileSync("pilot/ballots/orders.js", "utf8") + "; return orders")()
const drawings = JSON.parse(readFileSync("pilot/moderator/ballots.json", "utf8"))
for (const { graph, width, ids } of orders[process.argv[1] - 1])
  console.log(graph, width, ids.map((id, i) => "ABC"[i] + " = " + drawings[id].renderer).join(", "))
' 1
```

Put the rank given to `relay` in `rank_relay`, to `mermaid` in `rank_mermaid` and to `beautiful-mermaid` in `rank_beautiful`.

## R5 first paste

Correct means three parts, Checkout, Orders API and Order store, joined in that order by two arrows, with no error message. The store looks different from the other two. There are no playback buttons, because the graph has no story yet.

## R2 checklist

| Change | It is right when |
| --- | --- |
| Wait | After the first save is turned away, the Orders API shows as waiting |
| Retry | The first save shows as refused, and a later one from the API to the store succeeds |
| Confirmation | After the successful save, a message travels from the store back to the API |
| Rename | The drawing and every caption say "Order database". No reader-facing "Order store" is left. |

The order must be refusal, wait, retry, confirmation. Captions, step names, message labels and the number of steps are up to the author. The ID `jobs` can stay or change, as long as nothing reports an error. This is one correct answer:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order database)]
  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api "Order"
  %%@state api running
  %%@step refused "The order database is busy, so the API waits"
  %%@send api -> jobs "Save" blocked
  %%@state api waiting "Will try again"
  %%@step retry "The API tries again and the order database accepts"
  %%@send api -> jobs "Save"
  %%@state jobs running
  %%@step saved "The order database confirms the save"
  %%@send jobs -> api "Saved"
  %%@state jobs done
  %%@state api done
```

## R2 fan-out

It is right when the upload service connects to three separate workers, all three messages leave in the same step, the thumbnail and search workers end as done, and the virus scan ends as failed. Names and wording are up to the author. This is one correct answer:

```mermaid
flowchart LR
  upload[Upload service] --> thumbs[Thumbnails]
  upload --> scan[Virus scan]
  upload --> search[Search index]
  %%@relay 1
  %%@step share "The photo goes to three workers at once"
  %%@send upload -> thumbs "Photo"
  %%@send upload -> scan "Photo"
  %%@send upload -> search "Photo"
  %%@state thumbs running
  %%@state scan running
  %%@state search running
  %%@step finish "Two workers finish and the virus scan fails"
  %%@state thumbs done
  %%@state scan failed "Scan failed"
  %%@state search done
```

## R3 answers

Accept any wording that has these facts. Both answers must be right.

| Story | Question | Needed |
| --- | --- | --- |
| rr | 1 | On the laptop. Agent 1 holds all three host locks. "In a queue on the host" or "at a scheduler" is wrong. |
| rr | 2 | m1-linux, because Agent 2 took m4-mini first |
| Foreman | 1 | Only site-commands stops. site-console and site-e2e continue. |
| Foreman | 2 | When Foreman delivers the answer |

## Recovery answers

`pilot/facts/` has one file per variant, with its events, their times and the expected answers. Accept any wording that names the right event, everyone involved and the outcome. Leaving one of them out is a `fail`. Extra detail, such as why it happened, is never required.

## R5 cross-host results

**`mixed`**

- Prose, headings, the text sample and the sequence diagram's source stay in place around the three flowcharts.
- Read, VS Code and the site show the same parts, step order and written outcomes. The mail diagram opens on "The provider is busy and the mailer waits".
- Applying every diagram unchanged leaves the Markdown identical.
- Every diagram's controls can be used from the keyboard.

**`held`**

- Only site-commands waits, with "Needs an answer". site-console and site-e2e keep running. Foreman shows "Question held".
- The downloaded SVG shows this same moment, and opens on its own.
- The renamed label appears in the drawing, the Foreman panel and the written steps in every host.
- The broken line is reported on the correct line. While it is broken, the old picture is marked as an earlier version and can't be exported as current.
- The reopened file starts on `held`, because the source names it as the opening step.

**`resume`**

- The answer makes two hops: Claude Code to Foreman, then Foreman to site-commands. Both are in the SVG and the explanation.
- site-commands is running again, and the renamed label appears in the SVG and the explanation.
- The SVG shows the selected step, wherever playback had reached.
- Reopening the source goes back to `held`.

**`shop`**

- The preview export shows Retries with the retry worker running. The editor export shows Shop. Each export names the view before saving.
- Saving after an edit is refused.
- Retries alone gives `E_REFERENCE`, because it needs its parent views.
- **Copy system** reopens with all four views: Shop, Payments, Retries and Orders.

## R6 answers

| Fact | Needed | Where |
| --- | --- | --- |
| Where the charge waits | Pending charges, the queue | Retries |
| What tries again | The retry worker | Retries |
| After how long | One minute | Retries |
| What closes the order | Close order, after payment succeeds ("Paid") | Orders |

"Payments is waiting" is not enough for the first fact. "The timeout" is wrong for the last one.

Back at the start means Shop shows "Preview · Step 2 of 3" and "The provider times out and the order stays open", with Orders and Payments both waiting.
