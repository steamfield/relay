# What changes in the shop in January?

The team is rebuilding how the shop takes payments. The plan says what happens when.

```mermaid
gantt
  title Checkout rebuild
  dateFormat YYYY-MM-DD
  excludes weekends
  %%@relay 1
  %%@view plan
  %%@changes provider shop.payments shop.bank
  %%@changes retries shop.payments

  section Payments
  Retry failed charges          :done, retries, 2027-01-04, 5d
  Move to the new card provider :active, crit, provider, after retries, 10d
  Cut over                      :milestone, cut, after provider, 0d
```

The parts it talks about are in the shop. Payments charges the card at the provider,
and tries again when the provider doesn't answer. Open it to see how.

```mermaid
flowchart LR
  checkout[Checkout] --> orders[Orders]
  orders -->|Charge| payments[Payments]
  payments --> bank[Card provider]

  %%@relay 1
  %%@view shop "Online shop"
```

```mermaid
flowchart LR
  orders[Orders] --> charge[Charge card]
  charge --> bank[Card provider]
  charge -->|No answer| retries[Retries]
  retries --> bank

  %%@relay 1
  %%@view shop.payments
```
