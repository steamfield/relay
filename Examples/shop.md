# What happens when a card payment times out?

The shop keeps an order open while Payments waits to try again. Start with the checkout, then look inside Payments to see where the order goes and when the shop can try again.

```mermaid
flowchart LR
  checkout[Checkout] --> orders[Orders]
  orders -->|Charge| payments[Payments]
  payments --> bank[Card provider]

  %%@relay 1
  %%@view shop "Shop"
  %%@poster pending
  %%@step charge "Orders asks Payments to charge the card"
  %%@send orders -> payments "Charge"
  %%@state orders running
  %%@state payments running
  %%@step pending "The provider times out and the order stays open"
  %%@send payments -> bank "Charge" blocked
  %%@state payments waiting "Retry scheduled"
  %%@state orders waiting "Order open"
  %%@step paid "A later attempt succeeds and Orders closes the order"
  %%@send payments -> bank "Retry"
  %%@then
  %%@send bank -> payments "Approved"
  %%@state payments done
  %%@then
  %%@send payments -> orders "Paid"
  %%@state orders done
```

```mermaid
flowchart LR
  orders[Orders] --> api[Charge API]
  api --> bank[Card provider]
  api -->|Timeout| retry[Retries]
  retry --> bank

  %%@relay 1
  %%@view shop.payments
  %%@summary "A timeout sends the charge to Retries. The worker calls the same card provider."
```

```mermaid
flowchart LR
  api[Charge API] --> queue[Pending charges]
  queue --> worker[Retry worker]
  worker --> bank[Card provider]

  %%@relay 1
  %%@view shop.payments.retry
  %%@kind queue queue
  %%@kind worker worker
  %%@subtitle worker "After one minute"
  %%@poster queued
  %%@step queued "The pending charge waits in the queue"
  %%@send api -> queue "Enqueue"
  %%@state queue waiting "One minute"
  %%@step attempt "The retry worker calls the card provider"
  %%@send queue -> worker
  %%@state queue done
  %%@state worker running
  %%@then
  %%@send worker -> bank "Charge"
```

```mermaid
flowchart LR
  checkout[Checkout] --> intake[Order intake]
  intake --> store[(Open orders)]
  intake --> payments[Payments]
  payments -->|Paid| close[Close order]
  close --> store

  %%@relay 1
  %%@view shop.orders
  %%@summary "Orders saves the open order and closes it after payment succeeds."
```

An open order is different from a paid order. A timeout alone never closes it.
