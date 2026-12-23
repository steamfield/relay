# Payment

```mermaid
sequenceDiagram
  %%@relay 1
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
