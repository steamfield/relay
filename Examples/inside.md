# What do Orders and Stripe say to each other?

Open Orders to see the messages. They are written inside the part, in the same fence.

```mermaid
flowchart LR
  web[Website] --> orders --> stripe[Stripe]
  mermaid orders["Orders"] {
    sequenceDiagram
    %%@relay 1
    web->>orders: Place order
    orders->>stripe: Charge card
    stripe-->>orders: Approved
    orders-->>web: Order confirmed
  }

  %%@relay 1
  %%@view shop "Online shop"
```
