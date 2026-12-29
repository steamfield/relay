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
