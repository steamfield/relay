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
