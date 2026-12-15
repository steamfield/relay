# Shop platform

The web and mobile clients reach four services through the gateway. Follow an order from the gateway to storage and the event queue. Open Orders to see where the charge is made, then open Payment client to inspect its retry policy.

```mermaid
flowchart TB
  web[Web app] ==> cdn[CDN]
  mobile[Mobile app] ==> cdn
  cdn ==> gateway[API gateway]
  subgraph services[Services]
    auth[Auth]
    orders[Orders]
    catalog[Catalog]
    search[Search]
  end
  gateway --> auth
  gateway ==> orders
  gateway --> catalog
  gateway --> search
  auth --> users[(Users)]
  auth --> sessions[(Sessions)]
  orders ==> db[(Orders)]
  orders ==> events[order.events]
  orders --> payments[Payments]
  catalog --> products[(Catalog)]
  catalog --> cache[(Cache)]
  search --> cache
  search --> index[(Search index)]
  subgraph background[Background work]
    fulfil[Fulfilment]
    notify[Notifier]
    indexer[Indexer]
  end
  events -.-> fulfil
  events -.-> notify
  events -.-> indexer
  notify -.->|retry| events
  indexer --> index
  fulfil --> warehouse[Warehouse]
  notify --> mail[Mail]
  db -.->|replication| replica[(Orders replica)]
  reports[Reporting] --> replica

  %%@relay 1
  %%@view shop "Shop platform"
  %%@kind web client
  %%@kind mobile client
  %%@kind cdn gateway
  %%@kind gateway gateway
  %%@kind events queue
  %%@kind payments external
  %%@kind fulfil worker
  %%@kind notify worker
  %%@kind indexer worker
  %%@kind warehouse external
  %%@kind mail external
  %%@subtitle cdn "Fastly"
  %%@subtitle gateway "Envoy, four routes"
  %%@subtitle auth "Go"
  %%@subtitle orders "Kotlin"
  %%@subtitle catalog "Go"
  %%@subtitle search "Rust"
  %%@subtitle users "Postgres"
  %%@subtitle sessions "Redis"
  %%@subtitle db "Postgres"
  %%@subtitle events "Kafka"
  %%@subtitle products "Postgres"
  %%@subtitle cache "Redis"
  %%@subtitle index "OpenSearch"
  %%@subtitle payments "Stripe"
  %%@subtitle reports "dbt"
  %%@subtitle replica "Postgres"
  %%@subtitle warehouse "WMS API"
  %%@subtitle mail "Postmark"
```

```mermaid
flowchart TB
  gateway[API gateway] ==> http[HTTP handler]
  http --> valid[Validator]
  http ==> price[Pricing]
  http --> payclient[Payment client]
  price ==> writer[Order writer]
  valid --> writer
  payclient --> payments[Payments]
  writer ==> db[(Orders)]
  writer -.-> outbox[Outbox relay]
  outbox -.-> events[order.events]

  %%@relay 1
  %%@view shop.orders
  %%@kind outbox worker
  %%@subtitle http "POST /orders"
  %%@subtitle valid "stock, address"
  %%@subtitle price "tax, discounts"
  %%@subtitle payclient "3 tries"
  %%@subtitle writer "one transaction"
  %%@subtitle outbox "polls every 2 s"
  %%@subtitle payments "Stripe"
  %%@subtitle db "store"
  %%@subtitle events "queue"
```

```mermaid
flowchart TB
  http[HTTP handler] ==> req[Request builder]
  req --> keys[(Idempotency keys)]
  req ==> retry[Retry policy]
  retry ==> breaker[Circuit breaker]
  breaker ==> payments[Payments]

  %%@relay 1
  %%@view shop.orders.payclient
  %%@subtitle http "in Orders"
  %%@subtitle req "amount, currency"
  %%@subtitle keys "Redis, 24 h"
  %%@subtitle retry "3 tries, backoff"
  %%@subtitle breaker "opens after 5 failures"
  %%@subtitle payments "Stripe"
```

Payments runs outside the shop. The Payment client belongs to Orders.
