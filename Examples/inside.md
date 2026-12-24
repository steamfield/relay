# What do Orders and Stripe say to each other?

Open Orders to follow one payment. Open Stripe to see how many card payments went through today.
Both diagrams are written inside their parts, in the same fence.

```mermaid
flowchart LR
  web[Website] --> orders --> stripe
  mermaid orders["Orders"] {
    sequenceDiagram
    %%@relay 1
    web->>orders: Place order
    orders->>stripe: Charge card
    stripe-->>orders: Approved
    orders-->>web: Order confirmed
  }
  mermaid stripe["Stripe"] {
    pie
      title Card payments today
      "Approved" : 184
      "Declined" : 16
  }

  %%@relay 1
  %%@view shop "Online shop"
```
