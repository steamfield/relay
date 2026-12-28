/** The diagrams that every theme draws in its checks: each type with all it can have, and the examples. */
import { readdirSync } from 'node:fs'
import { cases } from './fixtures.mjs'
import { fence, read } from './look-fixtures.mjs'
import { source as conversation } from './sequence-play-fixtures.mjs'
import { order, source as regions } from './state-play-fixtures.mjs'

export const ownFill = '#f6d58a'
export const ownLine = '#c2417c'
const painted = `classDef mine fill:${ownFill},stroke:${ownLine}`

/** Links between any two of 19 parts, so a phone gets them as close together as they come. */
const crowd = ['flowchart LR', ...Array.from({ length: 19 }, (_, i) => `p${i}[Service ${i}]`),
  ...Array.from({ length: 40 }, (_, i) => `p${i % 19} -->|sends| p${(i * 5 + 1 + Math.floor(i / 19)) % 19}`)].join('\n')

/**
 * What every theme draws. `mine` are the parts with an author's color. `pairs` are two parts or links that mean
 * two things, and `turns` one that means something else after the first step named than after the second.
 */
export const documents = [
  { name: 'parts', mine: ['paid'], pairs: [['till', 'frame'], ['till', 'round'], ['round', 'pill'], ['till', 'drawer'],
    ['till>stock', 'till>frame']], markdown: fence(`flowchart LR
  subgraph shop [Shop]
    subgraph desk [Front desk]
      till[Till]
      frame[[Till]]
    end
    stock[(Stock)]
    jobs[Print jobs]
  end
  till ==> stock
  till --> frame -.-> jobs --> round(Till) --> pill([Till])
  stock --> drawer[Till] --> paid[Paid]:::mine
  pill --> ask{Paid?} --x ring(((End)))
  ask --o files@{ shape: docs, label: "Pages" } --> bank[Bank]
  door[Front door] --> till
  why@{ shape: note, label: "Kept for 30 days" } -.- files
  hex{{Prepare}} --> lean[/Input/] --> queue@{ shape: das, label: "Queue" } --> doc@{ shape: doc, label: "Receipt" }
  ${painted}
  %%@relay 1
  %%@view shop "Shop"
  %%@legend mine "Paid by card"
  %%@kind jobs worker
  %%@kind door gateway
  %%@kind bank external`) + '\n' + fence(`flowchart LR
  stock --> count[Count] --> drawer2[Drawer]
  %%@relay 1
  %%@view shop.drawer`) },
  { name: 'story', pairs: [['open', 'lock', 'take'], ['plain', 'lock', 'take']], markdown: fence(`flowchart LR
  plain[Name] --> lock[Name]
  plain --> open[Name] --> board[Orders]
  board --> work[Worker]
  board --> store[(Store)]
  %%@relay 1
  %%@view top "Shop"
  %%@kind work worker
  %%@rows board work store
  %%@step take "Name takes the lock"
  %%@send plain -> lock "Lock"
  %%@owner lock plain
  %%@step wait "The worker waits for the store"
  %%@send board -> store "Ask" blocked
  %%@state work waiting "For the store"
  %%@state store failed
  %%@step free "It lets go"
  %%@owner lock -
  %%@send board -> work "Go on" attention
  %%@state work done`) + '\n' + fence(`flowchart LR
  desk[Desk] --> shelf[Shelf]
  %%@relay 1
  %%@view top.open`) },
  { name: 'locks', markdown: fence(cases.rr) },
  { name: 'sequence', turns: [['checkout>payments', 'charge', 'answer']], markdown: fence(conversation) },
  { name: 'blocks', markdown: fence(`sequenceDiagram
  autonumber
  box lightblue Shop
  actor buyer as Buyer
  participant shop as Shop
  end
  participant jobs@{ "type": "queue", "alias": "Jobs" }
  participant files@{ "type": "database", "alias": "Files" }
  buyer->>+shop: Order
  loop Every hour
    shop-)jobs: Print
    rect lavender
      jobs->>files: Save
      files--xjobs: Full
    end
  end
  shop->>shop: Check
  Note over buyer,shop: Both wait
  shop-->>-buyer: Done`) },
  { name: 'state', mine: ['paid'], markdown: fence(`stateDiagram-v2
  [*] --> placed
  state check <<choice>>
  placed --> check
  check --> paid : approved
  check --> Shipping
  state Shipping {
    [*] --> moving
    moving --> door
    --
    [*] --> due
  }
  Shipping --> [*]
  note right of placed : Not paid yet
  ${painted}
  class paid mine
  %%@relay 1
  %%@legend mine "Paid by card"`) },
  { name: 'order', turns: [['paid', 'pay', 'pack'], ['Shipping', 'pack', 'deliver']], markdown: fence(order) },
  { name: 'regions', turns: [['placed', 'place', 'prepare']], markdown: fence(regions) },
  { name: 'er', mine: ['invoice'], markdown: fence(`erDiagram
  subgraph sales["Sales"]
    customer["Customer"] {
      int id PK
      string email UK
    }
    orders["Order"] {
      int id PK
      int customer_id FK
    }
  end
  customer ||--o{ orders : places
  orders ||..|{ parcel : "is sent as"
  invoice }|--o| orders : bills
  ${painted}
  class invoice mine
  %%@relay 1
  %%@legend mine "Paid by card"`) },
  { name: 'class', mine: ['Zebra'], markdown: fence(`classDiagram
  Animal <|-- Duck
  Animal <|-- Fish
  Animal <|-- Zebra
  Duck --* Pond
  Fish ..> Pond : lives in
  Animal : +int age
  Animal : +isMammal() bool
  class Duck {
    -String beak
    +swim()
  }
  note for Duck "It can fly"
  ${painted}
  cssClass "Zebra" mine
  %%@relay 1
  %%@legend mine "Not in the pond"`) },
  { name: 'gantt', pairs: [['rest', 'urgent'], ['rest', 'now']], markdown: fence(`gantt
  dateFormat YYYY-MM-DD
  excludes weekends
  section Payments
  Retry :done, old, 2027-01-04, 5d
  Move :active, now, after old, 10d
  Test :crit, urgent, after now, 5d
  Tell :rest, after now, 5d
  Open :milestone, after urgent, 0d`) },
  { name: 'pie', markdown: fence(`---
config:
  pie:
    donutHole: 0.5
  themeVariables:
    pie1: "${ownFill}"
---
pie showData
  "Late" : 42
  "Wrong size" : 27
  "Declined" : 19
  "Other" : 12`) },
  { name: 'gitGraph', markdown: fence(`gitGraph
  commit id: "Start"
  branch gifts
  commit id: "Wrap" type: HIGHLIGHT
  checkout main
  commit id: "Fee" type: REVERSE
  merge gifts tag: "Live"
  branch later
  cherry-pick id: "Wrap"`) },
  { name: 'crowd', markdown: fence(crowd) },
  // The other charts are here too, and a plan whose sections close on a phone.
  ...readdirSync(new URL('../Examples', import.meta.url))
    .map((file) => ({ name: file, markdown: read('Examples/' + file) })),
]
