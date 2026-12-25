# Checkout

An order is saved first. Then Payments asks the bank to charge the card.

```mermaid
flowchart LR
  shop[Shop] ==> orders[Orders]
  orders ==> payments[Payments]
  payments ==> bank[Bank]
  orders --> db[(Orders DB)]
  orders -.-> mail[Receipts]
  class payments,bank card
  classDef card fill:#e0601c80

  %%@relay 1
  %%@view checkout "Checkout"
  %%@legend card "Handles card details"
  %%@kind shop client
  %%@kind bank external
  %%@kind mail worker
  %%@poster paid
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order"
  %%@state orders running
  %%@then
  %%@send orders -> db "Save"
  %%@state db done "Open"
  %%@step charge "Payments asks the bank to charge the card"
  %%@send orders -> payments "Charge"
  %%@state payments running
  %%@step timeout "The bank doesn’t answer, so the order waits"
  %%@send payments -> bank "Charge" blocked
  %%@state payments waiting "Retry in 1 min"
  %%@state orders waiting "Open"
  %%@step retry "A minute later the retry goes through"
  %%@send payments -> bank "Retry"
  %%@state payments running
  %%@then
  %%@send bank -> payments "Paid"
  %%@state payments done "Paid"
  %%@step paid "The order closes and the receipt goes out"
  %%@send payments -> orders "Paid"
  %%@state orders done "Closed"
  %%@then
  %%@send orders -> db "Close"
  %%@send orders -> mail "Send"
  %%@state db done "Closed"
  %%@state mail done "Sent"
```

```mermaid
flowchart LR
  orders[Orders] --> charge[Charge]
  charge -.-> queue[Retries]
  queue -.-> worker[Worker]
  worker --> bank[Bank]

  %%@relay 1
  %%@view checkout.payments
  %%@kind queue queue
  %%@kind worker worker
  %%@poster queued
  %%@step queued "The charge waits in the retry queue"
  %%@send charge -> queue
  %%@state charge done "Timed out"
  %%@state queue waiting "1 charge"
  %%@step again "The retry worker charges the card again"
  %%@send queue -> worker
  %%@state queue idle "Empty"
  %%@state worker running
  %%@then
  %%@send worker -> bank "Retry"
```

When the bank doesn’t answer, the charge waits in a queue and a worker tries it again.
