# Briefs for trying the agent tools

Fixed requests for testing whether an agent can make a good diagram with [the agent tools](agent-tools.md). Give an agent the brief's text and nothing else. Don't reword a brief after its first run, or results can't be compared.

These are separate from the pilot in [RFC 026](../../RFCs/026-pilot.md), where people do timed tasks without an agent.

## How to run one

1. Run `npm run build:cli`, then pack the library:

   ```sh
   out=$(mktemp -d)
   node -e "import('./scripts/candidate/library.mjs').then((m) => m.packLibrary({ project: process.cwd(), output: process.argv[1] })).then(console.log)" "$out"
   ```

2. Make a new folder outside this repository. Run `npm init -y`, `npm install <archive>` and `git init` in it. For a brief that names a file, create that file with a title and one sentence.
3. From phase 4 on, run `npx relay-diagrams skill install --project`. Before that, add "Use the relay command. Start with `npx relay-diagrams guide`." to the brief.
4. Run the agent there, without this machine's personal settings:

   ```sh
   claude -p "<brief>" --setting-sources project --permission-mode acceptEdits --allowedTools "Bash(npx relay-diagrams *)" --output-format stream-json --verbose
   codex exec --skip-git-repo-check -s workspace-write --json "<brief>"
   ```

   Chrome can't start inside Codex's sandbox, so `sheet --png` fails there and Codex has only the text findings. That's a real condition for its users. Note it in the result.

5. Score the file with the rubric. Record the tool, date, commit, turns, whether it ran `check` and `sheet`, and the score.

## Rubric

A brief passes when all six are true:

1. `relay check <file> --strict` exits 0, with `--width` when the brief gives a column.
2. Everything the brief names is in the diagram.
3. It reads in the direction the brief asks for, and `check` doesn't say it turned.
4. No label was shortened until it stopped making sense.
5. The person sent nothing after the request.
6. Someone who hasn't read the brief can look at the pictures and say what the system does. Use a fresh agent with only the pictures, or a person.

"No warnings" alone is easy to cheat, by switching to top-down or dropping the hard parts. Rules 2 to 4 are there for that.

## The shop

Used at the end of phase 2, and for the plan's finish line.

> Write docs/shop.md, a diagram of an online shop that a new employee can explore. Read left to right. Customers use a website and a mobile app, and both go through a front door that checks requests. Behind it are accounts, orders and a product catalog. Orders charges cards through Stripe. Orders and the catalog put events on a stream, which feeds background work (packing orders and sending email) and reporting. Each of those parts except Stripe and the event stream should open to show what's inside it. Inside the website, checkout should open too. Inside orders, show how a card payment is retried safely, and let the payment part open. Inside background work, packing and email should each open. Inside the catalog, search should open. Inside the mobile app, offline sync should open. Our docs site's column is 1020 pixels wide.

It has 15 views: the outer one, eight inside it (website, mobile app, front door, accounts, orders, catalog, background work, reporting), and six deeper ones (checkout, payment, packing, email, search, sync). `apps/landing/src/diagrams/shop.md` is a finished answer. Don't show it to the agent. Check with `--width 1020`.

## The ten

1. Add an architecture diagram to README.md. The project is a photo-sharing site: a web app talks to an API, the API stores photos in object storage and details in Postgres, and a worker makes thumbnails from a queue.
2. In docs/checkout.md, show what happens when someone pays: checkout asks the payment service to charge the card, the payment service asks the bank, the bank approves, and checkout shows a receipt. Make it play step by step.
3. In docs/lock.md, show why two deploys can't run at once. The first takes a lock, the second is refused and waits, the first finishes and releases it, and the second gets it.
4. In docs/login.md, explain signing in with Google for someone in customer support. Include the person, our website, Google and our accounts service.
5. In docs/pipeline.md, draw our data pipeline, left to right: three sources (app events, billing and support tickets) land in raw storage, get cleaned, go into a warehouse, and feed dashboards and a forecasting model.
6. In docs/outage.md, show what happened in last night's outage. The cache went down, every request went to the database, the database slowed, and the API started timing out. Then someone restarted the cache and it recovered. Play it.
7. In docs/library.md, draw how a public library lends a book, from searching the catalog to returning it. It's for the library's website, so no technical words.
8. In docs/platform.md, draw our platform with six services: gateway, users, billing, search, notifications and files. Users, billing and search should each open to show at least three parts inside.
9. docs/orders.md already has a diagram. Rename the "db" part to "ledger" everywhere, and add a read-only copy of it that reporting uses. *(Setup: a three-view document where `db` appears in the outer view, inside `orders`, and in a `%%@same` line.)*
10. docs/big.md has warnings. Fix the diagram so it reads left to right in our 960 pixel column without losing anything it shows. *(Setup: a five-part left-to-right chain named Customer intake service, Order validation engine, Payment processing unit, Warehouse fulfilment hub and Delivery partner gateway. It needs 1064 pixels, and fits once the names are shorter.)*

## The full comparison

Ten briefs, on Claude Code and Codex, with the tools and with only the author guide: 40 runs. It tells us whether the tools are worth having. It uses a lot of Riley's agent usage, so **ask Riley before starting it.** The targets are in [the plan](agent-tools.md#how-well-know-it-worked).

## Results

Single trials on 23 December 2026, before the final review. Rule 6 was judged by Claude from the pictures, not by a fresh reader.

| Brief | Agent | Ran `check` and `sheet` unprompted | Turns | Result |
| --- | --- | --- | --- | --- |
| The shop | Claude Code | Both | 40 | Passes. 15 views, no warnings at 1020 px, and a ten-step story of the retry. It shortened "Customers" to "Shoppers" to save the last pixel |
| 1, photo site | Claude Code | Both | 14 | Passes. It dropped two link labels to stay left to right, and said so |
| 1, photo site | Codex | Both. The sandbox blocked Chrome, and it said it hadn't seen the drawing | | No warnings. It chose top to bottom, which the brief leaves open |
