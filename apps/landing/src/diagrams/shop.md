# Online shop

```mermaid
flowchart LR
  web[Website] ==> edge[Front door]
  mobile[Mobile app] ==> edge
  edge --> accounts[Accounts]
  edge ==> orders[Orders]
  edge --> catalog[Catalog]
  orders --> stripe[Stripe]
  orders ==> events[Event stream]
  catalog -.-> events
  events -.-> background[Background work]
  events -.-> reporting[Reporting]

  %%@relay 1
  %%@view shop "Online shop"
  %%@summary "Customers shop on the website or the mobile app. Every request goes through the front door. Slow work happens later, from the event stream."
  %%@kind web client
  %%@kind mobile client
  %%@kind edge gateway
  %%@kind stripe external
  %%@kind events queue
  %%@kind background worker
  %%@subtitle web "Browse and buy"
  %%@subtitle mobile "iOS and Android"
  %%@subtitle edge "Checks requests"
  %%@subtitle accounts "Who you are"
  %%@subtitle orders "From cart to paid"
  %%@subtitle catalog "Products, search"
  %%@subtitle stripe "Card payments"
  %%@subtitle events "What happened"
  %%@subtitle background "Packing and mail"
  %%@subtitle reporting "Sales and stock"
```

```mermaid
flowchart LR
  pages[Product pages] ==> cart[Cart]
  cart ==> checkout[Checkout]
  account[My account] --> client[API client]
  pages --> client
  checkout ==> client
  cart --> saved[(Browser storage)]
  client ==> edge[Front door]

  %%@relay 1
  %%@view shop.web
  %%@subtitle pages "Rendered on the server"
  %%@subtitle cart "Works signed out"
  %%@subtitle checkout "One page"
  %%@subtitle account "Orders and addresses"
  %%@subtitle saved "Keeps the cart"
  %%@subtitle client "Retries failed reads"
```

```mermaid
flowchart LR
  cart[Cart] ==> address[Address form]
  address --> delivery[Delivery dates]
  address ==> card[Card form]
  card --> vault[Stripe]
  card ==> place[Place order]
  place ==> client[API client]

  %%@relay 1
  %%@view shop.web.checkout
  %%@same vault shop.stripe
  %%@subtitle address "Fills in as you type"
  %%@subtitle delivery "From the carriers"
  %%@subtitle card "Hosted by Stripe"
  %%@subtitle vault "Keeps the number"
  %%@subtitle place "Safe to press twice"
```

```mermaid
flowchart LR
  push[Push messages] --> screens[Screens]
  scanner[Barcode scanner] --> screens
  screens ==> store[(Phone storage)]
  screens --> edge[Front door]
  store ==> sync[Offline sync]
  sync ==> edge

  %%@relay 1
  %%@view shop.mobile
  %%@subtitle push "Order updates"
  %%@subtitle scanner "Finds a product"
  %%@subtitle screens "Browse and buy"
  %%@subtitle store "Works with no signal"
  %%@subtitle sync "Sends changes later"
```

```mermaid
flowchart LR
  store[(Phone storage)] ==> changes[Change queue]
  changes ==> signal[Signal check]
  timer[Timer] -.-> signal
  signal ==> sender[Sender]
  sender ==> edge[Front door]
  sender --> conflict[Conflict check]

  %%@relay 1
  %%@view shop.mobile.sync
  %%@kind changes queue
  %%@kind sender worker
  %%@subtitle changes "Oldest first"
  %%@subtitle signal "Is the phone online?"
  %%@subtitle timer "Asks every minute"
  %%@subtitle sender "One at a time"
  %%@subtitle conflict "Newest edit wins"
```

```mermaid
flowchart LR
  web[Website] ==> cdn[CDN]
  mobile[Mobile app] ==> cdn
  cdn --> images[(Images)]
  cdn ==> firewall[Firewall]
  firewall --> counters[(Request counts)]
  firewall ==> gateway[API gateway]
  gateway --> accounts[Accounts]
  gateway ==> orders[Orders]
  gateway --> catalog[Catalog]

  %%@relay 1
  %%@view shop.edge
  %%@kind cdn gateway
  %%@kind gateway gateway
  %%@subtitle cdn "Copies near you"
  %%@subtitle images "Every product photo"
  %%@subtitle firewall "Stops bots and floods"
  %%@subtitle counters "100 a minute each"
  %%@subtitle gateway "Picks the service"
```

```mermaid
flowchart LR
  edge[Front door] ==> signin[Sign-in]
  edge --> profile[Profiles]
  signin --> google[Google sign-in]
  signin ==> risk[Risk check]
  risk ==> tokens[Session issuer]
  tokens ==> sessions[(Sessions)]
  signin --> users[(Customers)]
  profile --> users

  %%@relay 1
  %%@view shop.accounts
  %%@kind google external
  %%@subtitle signin "Password or Google"
  %%@subtitle profile "Names and addresses"
  %%@subtitle risk "New device or country"
  %%@subtitle tokens "Lasts 30 days"
  %%@subtitle sessions "Redis"
  %%@subtitle users "Postgres"
```

```mermaid
flowchart LR
  edge[Front door] ==> http[Order API]
  http --> valid[Validator]
  http --> price[Pricing]
  http --> payclient[Payment client]
  http ==> writer[Order writer]
  payclient --> stripe[Stripe]
  writer --> db[(Order store)]
  writer ==> outbox[Outbox]
  outbox ==> events[Event stream]

  %%@relay 1
  %%@view shop.orders
  %%@kind outbox worker
  %%@subtitle http "Takes the order"
  %%@subtitle valid "Stock and address"
  %%@subtitle price "Tax and discounts"
  %%@subtitle payclient "Never charges twice"
  %%@subtitle writer "All or nothing"
  %%@subtitle outbox "Sends every 2 s"
  %%@subtitle db "Postgres"
```

```mermaid
flowchart LR
  http[Order API] ==> req[Request builder]
  req --> keys[(Charge keys)]
  req ==> retry[Retry policy]
  retry ==> breaker[Circuit breaker]
  breaker ==> stripe[Stripe]

  %%@relay 1
  %%@view shop.orders.payclient
  %%@subtitle req "Amount and currency"
  %%@subtitle keys "One key per charge"
  %%@subtitle retry "3 tries"
  %%@subtitle breaker "Stops after 5 failures"
```

```mermaid
classDiagram
  class OrderLine {
    -int quantity
    -Money price
    +total() Money
  }
  class Order {
    -String number
    -Status status
    +add(line)
    +pay(method) Receipt
    +nextNumber()$ String
  }
  class PaymentMethod {
    <<interface>>
    +pay(amount)* Receipt
    +refund(amount)* Receipt
  }
  class Card {
    -String lastFour
    -Date expires
    +pay(amount) Receipt
    +refund(amount) Receipt
  }
  class Customer {
    +String name
    #String email
    +placeOrder() Order
  }
  class BusinessCustomer {
    -String taxNumber
    -Money creditLimit
    +placeOrder() Order
  }
  OrderLine "1..*" --* "1" Order
  Order ..> PaymentMethod
  Card ..|> PaymentMethod
  Customer "1" --> "0..*" Order : places
  Card "0..*" --o "1" Customer
  BusinessCustomer --|> Customer

  %%@relay 1
  %%@view shop.orders.http
```

```mermaid
stateDiagram-v2
  placed : Placed
  paid : Paid
  packing : Packing
  way : On its way
  delivered : Delivered
  refunded : Refunded
  state check <<choice>>
  [*] --> placed
  placed --> paid : card approved
  paid --> check
  check --> packing : in stock
  check --> refunded : sold out
  state Shipping {
    packing --> way
  }
  Shipping --> delivered
  delivered --> [*]
  refunded --> [*]

  %%@relay 1
  %%@view shop.orders.writer
  %%@step place "The order comes in"
  %%@send start -> placed
  %%@step pay "The card is approved, so the order is paid"
  %%@send placed -> paid
  %%@step pack "Everything is in stock, so it gets packed"
  %%@send paid -> check
  %%@then
  %%@send check -> packing
  %%@step deliver "The parcel leaves and arrives"
  %%@send packing -> way
  %%@then
  %%@send Shipping -> delivered
```

```mermaid
erDiagram
  customer["Customer"] {
    int id PK
    string name
    string email UK
    date joined_on
  }
  address["Address"] {
    int id PK
    int customer_id FK
    string street
    string city
    string postcode
  }
  order["Order"] {
    int id PK
    int customer_id FK
    int address_id FK
    datetime placed_at
    string status
  }
  item["Order line"] {
    int order_id PK, FK
    int product_id PK, FK
    int quantity
    decimal price
  }
  product["Product"] {
    int id PK
    string name
    decimal price
    int in_stock
  }
  payment["Payment"] {
    int id PK
    int order_id FK, UK
    decimal amount
    datetime paid_at
  }
  customer ||..o{ order : places
  customer ||..o{ address : has
  order }o..|| address : "goes to"
  order ||..o| payment : "is paid by"
  order ||--|{ item : contains
  item }o--|| product : "is for"

  %%@relay 1
  %%@view shop.orders.db
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view shop.stripe
  %%@kind bank external
  participant orders as Orders
  participant stripe as Stripe
  participant bank as Bank

  %%@step charge "Stripe asks the bank to charge the card"
  orders->>stripe: Pay for order
  stripe->>bank: Charge $42
  %%@state stripe waiting "For the bank’s answer"

  %%@step answer "The bank approves, and checkout can finish"
  alt Approved
    bank-->>stripe: Approved
    stripe-->>orders: Paid
    %%@state stripe done
  else Declined
    bank-->>stripe: Declined
  end
```

```mermaid
flowchart LR
  edge[Front door] ==> products[Product API]
  edge --> search[Search]
  products --> cache[(Cache)]
  products ==> store[(Products)]
  editor[Staff editor] --> store
  store -.-> feed[Change feed]
  feed -.-> index[(Search index)]
  search --> index
  feed -.-> events[Event stream]

  %%@relay 1
  %%@view shop.catalog
  %%@kind feed worker
  %%@subtitle products "Details, prices"
  %%@subtitle search "Finds products"
  %%@subtitle cache "Redis"
  %%@subtitle store "Postgres"
  %%@subtitle editor "Edits products"
  %%@subtitle feed "Every edit"
  %%@subtitle index "OpenSearch"
```

```mermaid
flowchart LR
  edge[Front door] ==> parser[Query reader]
  parser --> words[(Synonyms)]
  parser ==> matcher[Matcher]
  matcher --> index[(Search index)]
  matcher ==> ranker[Ranker]
  ranker --> sales[(Best sellers)]
  ranker ==> results[Results]

  %%@relay 1
  %%@view shop.catalog.search
  %%@subtitle parser "Fixes spelling"
  %%@subtitle words "Sofa means couch"
  %%@subtitle matcher "Finds 500 products"
  %%@subtitle ranker "Puts the best first"
  %%@subtitle sales "Updated nightly"
  %%@subtitle results "Top 24"
```

```mermaid
flowchart LR
  events[Event stream] ==> fulfil[Fulfilment]
  events --> notify[Notifications]
  events --> refunds[Refunds]
  fulfil ==> warehouse[Warehouse]
  fulfil -.-> failed[Failed jobs]
  notify -.-> failed
  refunds -.-> failed
  notify --> mail[Mail and text]
  refunds --> bank[Stripe]
  failed -.-> pager[Pager]

  %%@relay 1
  %%@view shop.background
  %%@kind fulfil worker
  %%@kind notify worker
  %%@kind refunds worker
  %%@kind failed queue
  %%@kind warehouse external
  %%@kind mail external
  %%@same bank shop.stripe
  %%@subtitle pager "Wakes an engineer"
  %%@subtitle fulfil "Gets the order shipped"
  %%@subtitle notify "Tells the customer"
  %%@subtitle refunds "Returns the money"
  %%@subtitle failed "After 5 tries"
  %%@subtitle warehouse "Packs the box"
  %%@subtitle mail "Postmark, Twilio"
  %%@subtitle bank "Card payments"
```

```mermaid
flowchart LR
  events[Event stream] ==> reserve[Reserve stock]
  reserve --> stock[(Stock)]
  reserve ==> carrier[Pick a carrier]
  carrier --> rates[Carrier prices]
  carrier ==> label[Print the label]
  label ==> warehouse[Warehouse]
  label --> tracking[Tracking page]

  %%@relay 1
  %%@view shop.background.fulfil
  %%@kind rates external
  %%@subtitle reserve "Holds each item"
  %%@subtitle stock "Postgres"
  %%@subtitle carrier "Cheapest on time"
  %%@subtitle rates "UPS, FedEx, DHL"
  %%@subtitle label "One for each box"
  %%@subtitle tracking "For the customer"
```

```mermaid
flowchart LR
  events[Event stream] ==> choose[Pick a message]
  choose --> prefs[(Preferences)]
  choose ==> write[Fill it in]
  write --> templates[(Templates)]
  write ==> send[Sender]
  send ==> mail[Mail and text]
  send -.-> failed[Failed jobs]

  %%@relay 1
  %%@view shop.background.notify
  %%@kind send worker
  %%@subtitle choose "Receipt, shipped, late"
  %%@subtitle prefs "Mail, text or neither"
  %%@subtitle write "Name, items, dates"
  %%@subtitle templates "In 12 languages"
  %%@subtitle send "Waits out the night"
```

```mermaid
flowchart LR
  events[Event stream] ==> raw[(Raw events)]
  raw ==> models[Models]
  models ==> tables[(Report tables)]
  tables --> dashboards[Dashboards]
  tables --> alerts[Stock alerts]
  tables --> finance[Finance export]

  %%@relay 1
  %%@view shop.reporting
  %%@kind models worker
  %%@subtitle raw "Kept for 2 years"
  %%@subtitle models "Run every night"
  %%@subtitle tables "Sales and stock"
  %%@subtitle dashboards "For every team"
  %%@subtitle alerts "When stock is low"
  %%@subtitle finance "Monthly"
```

```mermaid
xychart
  title "Orders a day"
  x-axis "Month" [Jun, Jul, Aug, Sep, Oct, Nov]
  y-axis "Orders a day"
  bar "Orders a day" [180, 210, 260, 250, 340, 430]
  line "Goal" [200, 240, 280, 320, 360, 400]

  %%@relay 1
  %%@view shop.reporting.dashboards
  %%@summary "In November the shop passed its goal for the first time in six months."
```
