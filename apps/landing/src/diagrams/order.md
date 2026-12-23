# Order

```mermaid
sequenceDiagram
  actor customer as Customer
  participant shop as Shop
  participant bank as Bank
  customer->>shop: Place order
  shop->>bank: Charge $42
  bank-->>shop: Approved
  shop-->>customer: Order confirmed
```
