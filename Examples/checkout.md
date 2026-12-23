# Who says what when a customer pays?

The shop's own drawing shows which parts talk to each other. Open Payments to see what they say, in order, from the first request to the bank's answer.

```mermaid
flowchart LR
  checkout[Checkout] --> payments[Payments] --> bank[Card provider]

  %%@relay 1
  %%@view shop "Shop"
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view shop.payments
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Card provider

  %%@step charge "Payments asks the bank to charge the card"
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  %%@state payments waiting "For the bank's answer"

  %%@step answer "The bank approves, and checkout can finish"
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
    %%@state payments done
  else Declined
    bank-->>payments: Declined
  end
```

The story follows the approved payment. The declined one stays in the drawing, so nobody forgets that it can happen.
