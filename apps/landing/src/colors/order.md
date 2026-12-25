```mermaid
flowchart LR
  shop[Shop] --> orders[Orders]
  orders --> db[(Orders DB)]
  orders -.-> receipts[Receipts]

  %%@relay 1
  %%@kind shop client
  %%@kind receipts queue
  %%@poster save
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order"
  %%@state orders running
  %%@step save "Orders waits until the order is saved"
  %%@send orders -> db "Save"
  %%@send orders -> receipts
  %%@state orders waiting "For Orders DB"
```
