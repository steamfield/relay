// Scenario sources, copied unchanged from Product.md and Scenarios.md.
// The mock renderer parses these strings. Nothing on a mock is drawn from data outside them.
window.RelayScenes = {
  checkoutPlain: `flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]`,

  checkout: `flowchart LR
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
  %%@state api done`,

  rr: `flowchart LR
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
  %%@state spare running`,

  foreman: `flowchart LR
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
  %%@state commands running "Update commands"`,

  billing: `graph TD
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
  %%@state ready done`,
  // General system-design cases. Not taken from any product; they exist so the design is not shaped around rr and Foreman.
  cache: `flowchart LR
  user(Browser) --> edge[CDN]
  edge --> lb[Load balancer]
  subgraph app[Application tier]
    api1[API server 1]
    api2[API server 2]
  end
  lb --> api1
  lb --> api2
  api1 --> cache[(Redis cache)]
  api1 --> db[(Postgres)]
  api2 --> cache
  api2 --> db

  %%@relay 1
  %%@summary "A read-through cache. Timing is illustrative."
  %%@kind user client
  %%@kind edge gateway
  %%@kind lb gateway
  %%@subtitle cache "user:42"
  %%@subtitle db "users table"
  %%@poster miss

  %%@step request "The request reaches an API server"
  %%@send user -> edge "GET /users/42"
  %%@then
  %%@send edge -> lb
  %%@then
  %%@send lb -> api1
  %%@state api1 running "GET /users/42"

  %%@step miss "The cache has no entry, so the server waits on the database" for 4500ms
  %%@send api1 -> cache "GET"
  %%@then
  %%@send cache -> api1 "Miss" attention
  %%@state cache idle "Empty"
  %%@then
  %%@send api1 -> db "SELECT"
  %%@state api1 waiting "Awaiting row"
  %%@state db running "Query"

  %%@step fill "The row comes back and the server fills the cache"
  %%@send db -> api1 "Row"
  %%@state db idle
  %%@state api1 running "Fill cache"
  %%@then
  %%@send api1 -> cache "SET ttl 60s"
  %%@state cache done "Fresh for 60 s"
  %%@state api1 done "200 in 48 ms"

  %%@step hit "The next request is served from the cache by the other server"
  %%@send lb -> api2
  %%@state api2 running "GET /users/42"
  %%@then
  %%@send api2 -> cache "GET"
  %%@then
  %%@send cache -> api2 "Hit"
  %%@state api2 done "200 in 3 ms"`,

  events: `flowchart LR
  orders[Orders service] --> topic[order.created]
  topic -.-> inv[Inventory]
  topic -.-> mail[Email sender]
  topic -.-> stats[Analytics]
  inv --> stock[(Stock DB)]
  mail --> smtp[Mail provider]
  mail --> dlq[Dead-letter queue]
  stats --> lake[(Warehouse)]

  %%@relay 1
  %%@summary "One event, three independent consumers. Timing is illustrative."
  %%@kind topic queue
  %%@subtitle topic "Topic"
  %%@rows topic inv mail stats
  %%@kind inv worker
  %%@kind mail worker
  %%@kind stats worker
  %%@kind smtp external
  %%@kind dlq queue
  %%@poster refused

  %%@step publish "An order is placed and one event is published"
  %%@send orders -> topic "order.created"
  %%@state orders done "Order 1187"
  %%@state topic running "1 event"

  %%@step fanout "Each consumer group receives its own copy"
  %%@send topic -> inv
  %%@send topic -> mail
  %%@send topic -> stats
  %%@state inv running "Reserve stock"
  %%@state mail running "Send receipt"
  %%@state stats running "Record sale"

  %%@step refused "Two consumers finish while the mail provider refuses the receipt" for 4500ms
  %%@send inv -> stock "Reserve"
  %%@send stats -> lake "Append"
  %%@send mail -> smtp "Send" blocked
  %%@state inv done "Reserved"
  %%@state stock done
  %%@state stats done "Recorded"
  %%@state lake done
  %%@state mail waiting "Retry 3 of 3"
  %%@state smtp failed "429 rate limited"

  %%@step dead "After the last retry the event is parked for a person to replay"
  %%@send mail -> dlq "order.created"
  %%@state mail failed "Gave up"
  %%@state dlq waiting "1 event to replay"
  %%@state topic done "2 of 3 delivered"`,

  failover: `flowchart LR
  lb[Load balancer]
  subgraph za[Zone A]
    apiA[API]
    dbA[(Replica A)]
  end
  subgraph zb[Zone B]
    apiB[API]
    dbB[(Replica B)]
  end
  lb --> apiA
  lb --> apiB
  apiA --> dbA
  apiB --> dbB

  %%@relay 1
  %%@summary "Health checks move traffic away from a failed zone. Timing is illustrative."
  %%@kind lb gateway
  %%@subtitle apiA "3 instances"
  %%@subtitle apiB "3 instances"
  %%@poster drain

  %%@step steady "Traffic is split across two zones"
  %%@send lb -> apiA
  %%@send lb -> apiB
  %%@state lb running "50 / 50"
  %%@state apiA running
  %%@state apiB running
  %%@state dbA running
  %%@state dbB running

  %%@step drain "Zone A stops answering health checks and all traffic goes to Zone B" for 4500ms
  %%@send lb -> apiA "Health check" blocked
  %%@state apiA failed "No response"
  %%@state dbA idle "No traffic"
  %%@state lb running "0 / 100"
  %%@then
  %%@send lb -> apiB
  %%@state apiB running "Double load"

  %%@step recover "Zone A passes its checks and takes traffic again"
  %%@send lb -> apiA "Health check"
  %%@state apiA running
  %%@state dbA running
  %%@state lb running "50 / 50"
  %%@state apiB running`,
  // A larger unfamiliar graph: 22 nodes, a long request chain, shared stores, a retry cycle, replication and two outside systems.
  platform: `flowchart LR
  web(Web app) ==> cdn[CDN]
  mobile(Mobile app) ==> cdn
  cdn ==> gw[API gateway]
  subgraph svc[Services]
    auth[Auth service]
    orders[Orders service]
    catalog[Catalog service]
    search[Search service]
  end
  gw --> auth
  gw ==> orders
  gw --> catalog
  gw --> search
  auth --> users[(Users DB)]
  auth --> sessions[(Session cache)]
  orders ==> ordersdb[(Orders DB)]
  orders ==> queue[order.events]
  orders --> pay[Payment provider]
  catalog --> catdb[(Catalog DB)]
  catalog --> cache[(Redis cache)]
  search --> cache
  search --> idx[(Search index)]
  queue -.-> fulfil[Fulfilment worker]
  queue -.-> notify[Notifier]
  queue -.-> indexer[Indexer]
  fulfil --> wms[Warehouse API]
  notify --> mail[Mail provider]
  notify -.->|retry| queue
  indexer --> idx
  ordersdb -.->|replication| replica[(Orders replica)]
  reports[Reporting] --> replica

  %%@kind web client
  %%@kind mobile client
  %%@kind cdn gateway
  %%@kind gw gateway
  %%@kind queue queue
  %%@kind pay external
  %%@kind wms external
  %%@kind mail external`
};

// Derived variants the scenarios ask for. Each is a mechanical edit of a source above.
(function () {
  const S = window.RelayScenes;
  const strip = (src) => src.split('\n').filter((l) => !l.trim().startsWith('%%@')).join('\n').trim();

  // ---- The shop: one system shown to an engineer, to a non-technical reader, and as a proposal with decisions. ----
  // Every view is built from the same parts, so positions and names stay comparable.
  const shopHead = `flowchart TB
  customer(Customer) -->|places an order| site[Shop website]
  site -->|sends the order| orders[Orders service]
  orders -->|asks for payment| pay[Payment provider]
  orders --> ok{Payment accepted?}
  ok -->|Yes: saves the order| db[(Orders DB)]
  ok -->|Yes: lines up an email| queue[order.placed]
  queue -->|sends the next one| mailer[Email worker]`;
  const shopToday = `
  ok -->|No: writes it down| failed[(Failed payments)]
  failed -->|read once a night| nightly[Nightly retry script]
  nightly -->|asks for payment again| pay`;
  const shopNext = `
  ok -->|No: lines up a retry| retry[Retry queue]
  retry -->|after the wait| payretry[Payment retry worker]
  payretry -->|asks for payment again| pay`;
  const shopMeta = `

  %%@kind customer client
  %%@kind queue queue
  %%@kind pay external
  %%@subtitle site "Next.js"
  %%@subtitle orders "POST /orders"
  %%@subtitle db "Postgres 16"
  %%@subtitle pay "Stripe API"
  %%@subtitle queue "SQS queue"
  %%@subtitle mailer "Lambda"
  %%@plain customer "You" "The person buying something"
  %%@plain site "Shop website" "The pages you see and click"
  %%@plain orders "Order desk" "Receives your order and deals with it"
  %%@plain pay "Card company" "An outside company that takes the money from your card"
  %%@plain db "Saved orders" "Where every accepted order is kept"
  %%@plain queue "Emails to send" "A list of confirmation emails waiting their turn"
  %%@plain mailer "Email sender" "Sends your confirmation email"`;
  const todayMeta = `
  %%@subtitle failed "Postgres table"
  %%@subtitle nightly "cron, 02:00"
  %%@plain failed "Failed payments" "A list of payments that did not go through"
  %%@plain nightly "Night-time retry" "Tries every failed payment once, at 2 in the morning"`;
  const nextMeta = `
  %%@kind retry queue
  %%@subtitle retry "SQS queue, delayed"
  %%@subtitle payretry "Lambda"
  %%@plain retry "Payments to try again" "A list of failed payments waiting for another try"
  %%@plain payretry "Retry payment" "Tries a failed payment again"`;
  S.shop = shopHead + shopToday + shopMeta + todayMeta;
  const walk = `
  %%@relay
  %%@step order "You place an order on the website"
  %%@send customer -> site "Your order"
  %%@then
  %%@send site -> orders "Your order"
  %%@step charge "The shop asks the card company to take the payment"
  %%@send orders -> pay "Take payment"`;
  S.shopPaid = S.shop + walk + `
  %%@step accepted "The card company says yes"
  %%@send pay -> orders "Accepted"
  %%@then
  %%@send orders -> ok "Accepted"
  %%@step saved "Your order is saved and a confirmation email is lined up"
  %%@send ok -> db
  %%@send ok -> queue
  %%@step email "The confirmation email reaches you a moment later"
  %%@send queue -> mailer "Email"
  %%@poster saved
  %%@summary "Outcome: you see “Order confirmed” straight away and get an email shortly after."`;
  S.shopDeclined = S.shop + walk + `
  %%@step declined "The card company says no"
  %%@send pay -> orders "Declined" attention
  %%@then
  %%@send orders -> ok "Declined" attention
  %%@step written "The failure is written down and nothing else happens"
  %%@send ok -> failed
  %%@step night "At 2 in the morning the shop tries your card one more time"
  %%@send failed -> nightly "Failed payment"
  %%@then
  %%@send nightly -> pay "Take payment"
  %%@poster written
  %%@summary "Outcome: you see “Payment failed”. Nothing is tried again until 2 am, and you are not told what happens next."`;
  // The agent's proposal: both versions of the failure branch are drawn, and each part and link says whether it is new or going away.
  const proposal = shopHead + shopToday + shopNext + shopMeta + todayMeta + nextMeta + `
  %%@change orders changed "lines up a failed payment for another try soon after, where today it only writes the failure down."
  %%@change retry added "holds a failed payment until it is time to try again."
  %%@change payretry added "asks the card company again, up to three tries in total."
  %%@change ok -> retry added "replaces writing the failure down."
  %%@change retry -> payretry added
  %%@change payretry -> pay added
  %%@change failed removed "is no longer needed once failed payments go to the retry list."
  %%@change nightly removed "is no longer needed. Today it is the only retry, at 2 am."
  %%@change ok -> failed removed
  %%@change failed -> nightly removed
  %%@change nightly -> pay removed`;
  S.shopProposal = proposal + `
  %%@ask D1 retry "How long after a failed payment should the shop try the card again?" "One minute. Most customers are still on the page and can be shown the result." "Ten minutes. Fewer repeat declines from the card company, but the customer has left and must be emailed."
  %%@ask D2 payretry "If all three tries fail, what should happen to the order?" "Keep the order open for a day and email the customer a link to pay another way." "Cancel the order and email the customer that it was cancelled."
  %%@fact confirmed "A payment is tried at most three times in total. You set this on 3 December."
  %%@fact assumed "The card company allows a second try on the same order without the customer present."
  %%@fact assumed "Nothing else reads the failed payments list."
  %%@fact open "What the customer sees on the page while a retry is waiting."`;
  // After the person replies "D1 A". D1 is answered and kept; the retry list now states the wait; D2 is still open.
  S.shopRevised = proposal.replace('"A list of failed payments waiting for another try"', '"A list of failed payments. Each waits one minute for another try"').replace('SQS queue, delayed', 'SQS queue, 60 s delay') + `
  %%@ask D1 retry "How long after a failed payment should the shop try the card again?" "One minute." "Ten minutes."
  %%@answer D1 "A: one minute. The customer is still on the page and is shown the result." "you, 14 December"
  %%@ask D2 payretry "If all three tries fail, what should happen to the order?" "Keep the order open for a day and email the customer a link to pay another way." "Cancel the order and email the customer that it was cancelled."
  %%@fact confirmed "A payment is tried at most three times in total. You set this on 3 December."
  %%@fact confirmed "A failed payment is tried again after one minute. Decision D1."
  %%@fact assumed "The card company allows a second try on the same order without the customer present."
  %%@fact assumed "Nothing else reads the failed payments list."
  %%@fact confirmed "While a retry is waiting the page says “Trying your card again”. Follows from D1."`;
  // Focus view for a narrow screen: only what the proposal touches and its nearest neighbours. Authored by hand here; the product would derive it.
  S.shopFocus = `flowchart TB
  ok{Payment accepted?} -->|No: lines up a retry| retry[Retry queue]
  retry -->|after the wait| payretry[Payment retry worker]
  payretry -->|asks for payment again| pay[Payment provider]
  %%@kind retry queue
  %%@kind pay external
  %%@plain pay "Card company" "Takes the money from your card"
  %%@plain retry "Payments to try again" "Failed payments waiting for another try"
  %%@plain payretry "Retry payment" "Tries a failed payment again"
  %%@change retry added
  %%@change payretry added
  %%@change ok -> retry added
  %%@change retry -> payretry added
  %%@change payretry -> pay added
  %%@ask D1 retry "How long after a failed payment should the shop try the card again?" "One minute. Most customers are still on the page and can be shown the result." "Ten minutes. Fewer repeat declines, but the customer has left and must be emailed."
  %%@ask D2 payretry "If all three tries fail, what should happen to the order?" "Keep the order open for a day and email a link to pay another way." "Cancel the order and email the customer."`;
  S.rrPlain = strip(S.rr);
  S.foremanPlain = strip(S.foreman);
  S.billingPlain = strip(S.billing);
  S.cachePlain = strip(S.cache);
  S.eventsPlain = strip(S.events);
  S.failoverPlain = strip(S.failover);
  // Scenarios.md failure-state check: audit waiting -> failed "Delivery refused".
  S.billingFailed = S.billing.replace('%%@state audit waiting "Retry pending"', '%%@state audit failed "Delivery refused"');
  // Long-label stress: unbroken queue name, longer worker title and detail.
  S.billingLong = S.billing
    .replace('jobs[Monthly statement queue]', 'jobs[monthly_statement_generation_queue]')
    .replace('writer[PDF worker]', 'writer[Statement PDF render worker]')
    .replace('"Missing audit record"', '"Missing audit record for March"');
  S.rrLong = S.rr
    .replace('%%@subtitle three "bun test lib"', '%%@subtitle three "bun test packages/lib --coverage"')
    .replace('linux[m1-linux]', 'linux[m1-linux-builder-02]');
})();
