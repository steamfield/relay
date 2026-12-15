# Stories for design and acceptance

Use these sources unchanged for the first design review and then as contract fixtures. They are shortened, illustrative retellings of the [landing-page examples](Problem-statement.md). They contain no recordings. All expected outcomes refer to [settled steps](Language.md) unless a time is specified. The diagrams are source examples for a future renderer.

## A. rr holds the hosts

The waiting processes live on the laptop. A box labeled “scheduler” between the processes and hosts would misrepresent rr. Each laptop node here stands for one agent's own rr process. The graph includes the failed probe that explains Agent 3’s second choice. Earlier polling is condensed into the waiting state.

```mermaid
flowchart LR
  subgraph local[Your laptop]
    one[Agent 1]
    two[Agent 2]
    three[Agent 3]
    four[Agent 4]
  end
  mini[m4-mini]
  linux[m1-linux]
  spare[m1-mini]
  one --> mini
  one --> linux
  one --> spare
  two --> mini
  three --> mini
  three --> linux
  four --> spare

  %%@relay 1
  %%@summary "Each agent runs its own rr process. A parallel run holds all three host locks until its last task finishes."
  %%@kind one worker
  %%@kind two worker
  %%@kind three worker
  %%@kind four worker
  %%@kind mini host
  %%@kind linux host
  %%@kind spare host
  %%@subtitle one "rr test"
  %%@subtitle two "pytest auth"
  %%@subtitle three "bun test lib"
  %%@poster busy

  %%@step split "Agent 1 takes all three hosts"
  %%@send one -> mini "Lock"
  %%@send one -> linux "Lock"
  %%@send one -> spare "Lock"
  %%@state one running "Three tasks"
  %%@owner mini one
  %%@state mini running "test-api"
  %%@owner linux one
  %%@state linux running "test-web"
  %%@owner spare one
  %%@state spare running "test-jobs"

  %%@step busy "Agents 2 and 3 wait on the laptop while Agent 1 holds every lock" for 4500ms
  %%@state linux done "test-web passed"
  %%@state two waiting "Retry pending"
  %%@state three waiting "Retry pending"

  %%@step release "The last task finishes and all three hosts release their locks" for 1500ms
  %%@state one running "Collecting results"
  %%@owner mini -
  %%@state mini idle
  %%@owner linux -
  %%@state linux idle
  %%@owner spare -
  %%@state spare idle

  %%@step results "The three results return to Agent 1" for 1700ms
  %%@send mini -> one "Passed"
  %%@send linux -> one "Passed"
  %%@send spare -> one "Passed"
  %%@state one done "3 passed"

  %%@step claim "Agent 2 retries first and gets m4-mini"
  %%@send two -> mini
  %%@state two running
  %%@owner mini two
  %%@state mini running

  %%@step next "Agent 3 finds m4-mini taken and gets m1-linux"
  %%@send three -> mini "Locked" blocked
  %%@then
  %%@send three -> linux "Lock"
  %%@state three running
  %%@owner linux three
  %%@state linux running

  %%@step arrive "Agent 4 takes the remaining free host without waiting"
  %%@send four -> spare
  %%@state four running
  %%@owner spare four
  %%@state spare running
```

| Inspect | Required observation |
| --- | --- |
| 350 ms | Three simultaneous outbound packets at half distance on their own routes. No host is marked Locked yet. |
| `busy` at 3200 ms | All three hosts are held by Agent 1. The test on m1-linux has finished but its lock persists. Agents 2 and 3 are waiting inside the laptop group. Agent 4 is idle. No packet is in flight. |
| `release` at 7700 ms | All hosts are free. Both waiting processes still wait. The diagram holds this moment for reading. In the original, result travel begins at release. |
| `results` at 9900 ms | All three replies point back to Agent 1. Each host was free throughout the transfer. |
| `claim` then `busy` | Going back removes the new owner and the completed result. The picture matches the original poster. |
| `next` at 14800 ms | The m4-mini probe fails. Agent 2 still holds it. Agent 3 remains waiting while its second probe starts. |
| `next` at 15500 ms | The rejected path and the successful m1-linux acquisition are both readable, including on a direct jump. |
| `arrive` at 18000 ms | Agents 2, 3 and 4 each own a different host. Agent 1 is done. The last caption explains why 4 never waited. |

**Ask readers** “Where are Agents 2 and 3 waiting, and what keeps them there?” and “Which host does Agent 3 get, and why?” Expect the laptop and three locks held by Agent 1, then m1-linux because Agent 2 claimed m4-mini first.

## B. Foreman holds one question

Keep Claude, the daemon and the three worktrees visible through the exchange. The question and answer pass through the daemon in separate hops. This example deliberately makes each delivery visible. On the original page the worker switches to Waiting when it sends the question and resumes as Claude sends the answer. Here those changes happen on arrival at the daemon and back at the worker respectively. This timing illustrates message order. It is not evidence of actual process latency or a specification of the daemon.

```mermaid
flowchart LR
  lead[Claude Code] --> board[Foreman daemon]
  board --> consoleJob[site-console]
  board --> commands[site-commands]
  board --> checks[site-e2e]

  %%@relay 1
  %%@summary "Illustrative timing. Foreman holds one question while two delegates continue. Each change is shown on message delivery."
  %%@kind lead client
  %%@rows board consoleJob commands checks
  %%@subtitle board "Dispatch board"
  %%@subtitle consoleJob "gpt-astra"
  %%@subtitle commands "gpt-sol"
  %%@subtitle checks "gpt-terra"
  %%@kind consoleJob worker
  %%@kind commands worker
  %%@kind checks worker
  %%@poster held

  %%@step start "Claude starts three worktrees through Foreman"
  %%@send lead -> board "Start"
  %%@state board running "Three worktrees"
  %%@state lead running "Supervising"

  %%@step assign "Foreman dispatches three independent tasks"
  %%@send board -> consoleJob
  %%@send board -> commands
  %%@send board -> checks
  %%@state consoleJob running "Build console"
  %%@state commands running "Update commands"
  %%@state checks running "Browser tests"

  %%@step held "Foreman holds one question while site-console and site-e2e continue" for 4500ms
  %%@send commands -> board "Ask" attention
  %%@state commands waiting "Needs an answer"
  %%@state board running "Question held"
  %%@then
  %%@send board -> lead "Question" attention
  %%@state lead running "Review question"

  %%@step resume "Claude answers and Foreman releases site-commands" for 4000ms
  %%@send lead -> board "Answer"
  %%@state lead running "Supervising"
  %%@state board running "Answer received"
  %%@then
  %%@send board -> commands "Resume"
  %%@state board running "Three worktrees"
  %%@state commands running "Update commands"
```

| Inspect | Required observation |
| --- | --- |
| `assign` | Three outgoing transfers. Every delegate is running. The board repeats their statuses in the same order. |
| `held` at 7100 ms | The question reaches Foreman. The worker and matching row change to Waiting together as the second transfer starts. |
| `held` at 7800 ms | Both hops are visible in order. Only site-commands waits. “Question held” and “Review question” are both readable. |
| `resume` at 11600 ms | Foreman has the answer. The waiting worker has yet to receive it. |
| `resume` at 12300 ms | The original worker resumes on the same node. The other two never enter a waiting state. Selecting this step exposes both deliveries in order. |

**Ask readers** “Which work stops, and which continues?” and “In this illustration, does the worker resume when Claude answers or when Foreman delivers the answer?” Expect only site-commands to wait, the other two to continue, and the return hop to release the wait.

## C. The invoice is archived but delivery fails

Use the same design vocabulary on a decision, parallel work and a join. This graph shows both possible routes. The authored story follows a missing statement. No runtime condition chooses a branch.

```mermaid
graph TD
  client(Billing dashboard) --> lookup{Already stored?}
  lookup -->|Yes| ready[Download]
  lookup -->|No| jobs[Monthly statement queue]
  jobs -.-> writer[PDF worker]
  jobs -.-> audit[Audit service]
  writer --> archive[(Archive)]
  archive --> receipt[Receipt service]
  audit --> receipt
  receipt --> ready

  %%@relay 1
  %%@kind client client
  %%@kind jobs queue
  %%@kind writer worker
  %%@subtitle archive "Monthly invoices"
  %%@rows jobs writer audit
  %%@poster error

  %%@step miss "The statement is missing, so Billing queues it"
  %%@send client -> lookup "Find"
  %%@then
  %%@send lookup -> jobs "Missing"
  %%@state jobs running

  %%@step parallel "The PDF and audit record are prepared independently"
  %%@send jobs -> writer "Render"
  %%@send jobs -> audit "Record"
  %%@state writer running
  %%@state audit running
  %%@state jobs idle

  %%@step error "The file is stored but the receipt service refuses the audit record" for 4500ms
  %%@send writer -> archive "Write"
  %%@owner archive writer
  %%@state archive done "Stored"
  %%@state writer done
  %%@then
  %%@send archive -> receipt "File ready"
  %%@send audit -> receipt "Busy" blocked
  %%@owner archive -
  %%@state audit waiting "Retry pending"
  %%@state receipt waiting "Missing audit record"

  %%@step retry "Only the audit service retries before download opens"
  %%@send audit -> receipt "Accepted"
  %%@state audit done
  %%@state receipt done
  %%@then
  %%@send receipt -> ready "Available"
  %%@state ready done
```

At `miss` the Yes path remains visible and inactive. At 7100 ms the writer has finished and still holds the archive. At `error` settlement (7800 ms) the archive is free and stored. The rejected audit delivery keeps the receipt pending. The queue's summary shows a finished worker and a waiting service. At `retry` settlement (12300 ms) the PDF has been written exactly once. Returning to `error` restores the refused delivery. Test both a long unbroken queue name and a second figure with the same IDs.

**Ask readers** “Why can’t the customer download a stored PDF?” and “What work repeats on retry?” Expect the missing audit record and only its delivery to the receipt service. The worker never renders the file twice.

For the failure-state visual check, vary the failed delivery by changing the audit node’s `waiting` to `failed` with detail “Delivery refused”. Verify that it remains distinct from the waiting receipt service in grayscale. Keep the original fixture for timed tasks.
